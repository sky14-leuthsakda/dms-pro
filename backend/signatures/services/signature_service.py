import base64
import io
import uuid

from django.core.exceptions import PermissionDenied, ValidationError
from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone
from PIL import Image

from documents.validators import validate_image_bytes, validate_image_file
from services import notification_service
from services.audit_service import get_client_ip, log_enterprise_action
from services.crypto_service import calculate_file_hash

from .. import policies
from ..models import DocumentSignature, OrganizationStamp, PersonalSignature, SavedSignature, SignatureRequest
from .stamp_processing import process_circular_stamp_image

MAX_SIGNATURE_IMAGE_BYTES = 5 * 1024 * 1024


def _delete_stored_file(field_file):
    """Delete an underlying file from storage if it exists."""
    if not field_file or not getattr(field_file, 'name', None):
        return
    storage = field_file.storage
    name = field_file.name
    try:
        if storage.exists(name):
            storage.delete(name)
    except Exception:
        pass


def _read_encrypted_image(field_file):
    """Read and return decrypted bytes from an encrypted ImageField."""
    if not field_file or not getattr(field_file, 'name', None):
        raise ValidationError('Image file does not exist.')
    with field_file.open('rb') as f:
        if hasattr(f, 'seek'):
            f.seek(0)
        return f.read()


def image_bytes_to_data_url(raw_bytes):
    """Encode verified image bytes into a base64 data URL."""
    with Image.open(io.BytesIO(raw_bytes)) as img:
        fmt = (img.format or 'PNG').upper()
    mime_map = {
        'PNG': 'image/png',
        'JPEG': 'image/jpeg',
        'JPG': 'image/jpeg',
        'WEBP': 'image/webp',
    }
    mime = mime_map.get(fmt, 'image/png')
    encoded = base64.b64encode(raw_bytes).decode('ascii')
    return f'data:{mime};base64,{encoded}'


def decode_signature_data_url(data_url):
    """Decode and validate a base64 image data URL and return a PNG ContentFile."""
    if not data_url or not isinstance(data_url, str):
        raise ValidationError('Invalid signature image data.')

    raw_str = data_url.strip()
    if ',' in raw_str:
        header, b64_payload = raw_str.split(',', 1)
        if not header.lower().startswith('data:image/') or ';base64' not in header.lower():
            raise ValidationError('Signature data URL must be a base64-encoded image.')
    else:
        b64_payload = raw_str

    try:
        raw_bytes = base64.b64decode(b64_payload, validate=True)
    except Exception:
        raise ValidationError('Invalid base64 signature image data.')

    if len(raw_bytes) > MAX_SIGNATURE_IMAGE_BYTES:
        raise ValidationError('Signature image must not exceed 5 MB.')

    validate_image_bytes(raw_bytes, allowed_formats=('PNG', 'JPEG', 'WEBP'))

    with Image.open(io.BytesIO(raw_bytes)) as img:
        png_buffer = io.BytesIO()
        img.save(png_buffer, format='PNG')
        png_bytes = png_buffer.getvalue()

    return ContentFile(png_bytes, name=f'personal_sig_{uuid.uuid4().hex}.png')


def read_personal_signature_image_bytes(personal_sig):
    """Decrypt and return raw bytes for a PersonalSignature image."""
    return _read_encrypted_image(personal_sig.image)


def read_stamp_image_bytes(stamp):
    """Decrypt and return raw bytes for an OrganizationStamp image."""
    return _read_encrypted_image(stamp.image)


@transaction.atomic
def create_personal_signature(user, name, title='', image_file=None, signature_data_url='', is_default=False):
    """Create a PersonalSignature from an uploaded image or base64 data URL."""
    if not policies.can_manage_personal_signature(user):
        raise PermissionDenied('Authentication is required to manage personal signatures.')

    if image_file is not None:
        validate_image_file(image_file, max_size=MAX_SIGNATURE_IMAGE_BYTES)
        stored_image = image_file
    elif signature_data_url:
        stored_image = decode_signature_data_url(signature_data_url)
    else:
        raise ValidationError('Either an image file or signatureDataUrl is required.')

    if is_default:
        PersonalSignature.objects.filter(user=user, is_default=True).update(is_default=False)

    personal_sig = PersonalSignature.objects.create(
        user=user,
        name=name.strip(),
        title=(title or '').strip(),
        image=stored_image,
        is_default=bool(is_default),
    )
    return personal_sig


@transaction.atomic
def update_personal_signature(
    personal_sig,
    user,
    name=None,
    title=None,
    image_file=None,
    signature_data_url=None,
    is_default=None,
):
    """Update a PersonalSignature, clearing sibling defaults and removing replaced files."""
    if not policies.can_manage_personal_signature(user, personal_sig):
        raise PermissionDenied('You do not have permission to update this personal signature.')

    old_image_name = None
    old_storage = None
    update_fields = ['updated_at']

    if name is not None:
        personal_sig.name = name.strip()
        update_fields.append('name')
    if title is not None:
        personal_sig.title = title.strip()
        update_fields.append('title')
    if is_default is not None:
        if is_default:
            PersonalSignature.objects.filter(user=user, is_default=True).exclude(pk=personal_sig.pk).update(
                is_default=False
            )
        personal_sig.is_default = bool(is_default)
        update_fields.append('is_default')

    new_image = None
    if image_file is not None:
        validate_image_file(image_file, max_size=MAX_SIGNATURE_IMAGE_BYTES)
        new_image = image_file
    elif signature_data_url:
        new_image = decode_signature_data_url(signature_data_url)

    if new_image is not None:
        if personal_sig.image and personal_sig.image.name:
            old_image_name = personal_sig.image.name
            old_storage = personal_sig.image.storage
        personal_sig.image = new_image
        update_fields.append('image')

    personal_sig.save(update_fields=update_fields)

    if old_image_name and old_storage and old_image_name != personal_sig.image.name:
        try:
            if old_storage.exists(old_image_name):
                old_storage.delete(old_image_name)
        except Exception:
            pass

    return personal_sig


@transaction.atomic
def delete_personal_signature(personal_sig, user):
    """Delete a PersonalSignature and remove its encrypted image from storage."""
    if not policies.can_manage_personal_signature(user, personal_sig):
        raise PermissionDenied('You do not have permission to delete this personal signature.')

    image_field = personal_sig.image
    image_name = image_field.name if image_field else None
    storage = image_field.storage if image_field else None
    personal_sig.delete()
    if image_name and storage:
        try:
            if storage.exists(image_name):
                storage.delete(image_name)
        except Exception:
            pass


def preview_circular_stamp_image(user, image_file):
    """Validate and process an uploaded stamp in memory without persisting it."""
    if not policies.can_manage_stamps(user):
        raise PermissionDenied('Only CEO or Admin users may manage organization stamps.')

    validate_image_file(image_file, max_size=MAX_SIGNATURE_IMAGE_BYTES)
    processed = process_circular_stamp_image(image_file)
    raw_bytes = processed.read()
    with Image.open(io.BytesIO(raw_bytes)) as img:
        width, height = img.size
    encoded = base64.b64encode(raw_bytes).decode('ascii')
    return {
        'previewDataUrl': f'data:image/png;base64,{encoded}',
        'width': width,
        'height': height,
    }


@transaction.atomic
def create_organization_stamp(user, name, stamp_type, image_file, department=None, is_active=True):
    """Create a department or company OrganizationStamp (CEO/Admin only)."""
    if not policies.can_manage_stamps(user):
        raise PermissionDenied('Only CEO or Admin users may manage organization stamps.')

    validate_image_file(image_file, max_size=MAX_SIGNATURE_IMAGE_BYTES)
    processed_image = process_circular_stamp_image(image_file)

    stamp = OrganizationStamp(
        name=name.strip(),
        stamp_type=stamp_type,
        department=department,
        image=processed_image,
        is_active=bool(is_active),
        created_by=user,
    )
    stamp.clean()
    stamp.save()
    return stamp


@transaction.atomic
def update_organization_stamp(
    stamp,
    user,
    name=None,
    stamp_type=None,
    department=...,
    image_file=None,
    is_active=None,
):
    """Update an OrganizationStamp (CEO/Admin only) and clean up replaced image files."""
    if not policies.can_manage_stamps(user, stamp):
        raise PermissionDenied('Only CEO or Admin users may manage organization stamps.')

    old_image_name = None
    old_storage = None

    if name is not None:
        stamp.name = name.strip()
    if stamp_type is not None:
        stamp.stamp_type = stamp_type
    if department is not ...:
        stamp.department = department
    if is_active is not None:
        stamp.is_active = bool(is_active)

    if image_file is not None:
        validate_image_file(image_file, max_size=MAX_SIGNATURE_IMAGE_BYTES)
        processed_image = process_circular_stamp_image(image_file)
        if stamp.image and stamp.image.name:
            old_image_name = stamp.image.name
            old_storage = stamp.image.storage
        stamp.image = processed_image

    stamp.clean()
    stamp.save()

    if old_image_name and old_storage and old_image_name != stamp.image.name:
        try:
            if old_storage.exists(old_image_name):
                old_storage.delete(old_image_name)
        except Exception:
            pass

    return stamp


@transaction.atomic
def delete_organization_stamp(stamp, user):
    """Delete an OrganizationStamp (CEO/Admin only) and remove its image file."""
    if not policies.can_manage_stamps(user, stamp):
        raise PermissionDenied('Only CEO or Admin users may manage organization stamps.')

    image_field = stamp.image
    image_name = image_field.name if image_field else None
    storage = image_field.storage if image_field else None
    stamp.delete()
    if image_name and storage:
        try:
            if storage.exists(image_name):
                storage.delete(image_name)
        except Exception:
            pass


@transaction.atomic
def execute_document_signature(
    document,
    user,
    signature_data='',
    signer_title='',
    signature_type='draw',
    notes='',
    request=None,
    personal_signature=None,
    personal_signature_id=None,
    stamp=None,
    stamp_id=None,
):
    """
    Business Logic ສຳລັບການເຊັນ Digital Signature ບົນເອກະສານ:
    - ຄຳນວນ SHA-256 Hash ຈາກໄຟລ໌
    - ສ້າງ DocumentSignature record (ຮອງຮັບ PersonalSignature ແລະ OrganizationStamp)
    - ອັບເດດສະຖານະ SignatureRequest ທີ່ຄ້າງຢູ່
    - ຖ້າເອກະສານຢູ່ໃນສະຖານະ review ໃຫ້ປ່ຽນເປັນ approved
    - ບັນທຶກ Enterprise Audit Log
    """
    if personal_signature is None and personal_signature_id is not None:
        personal_signature = PersonalSignature.objects.filter(pk=personal_signature_id).first()
        if personal_signature is None:
            raise ValidationError({'personalSignatureId': 'Personal signature not found.'})

    if personal_signature is not None:
        if not policies.can_manage_personal_signature(user, personal_signature):
            raise PermissionDenied('You do not have permission to use this personal signature.')
        if not signature_data:
            raw_sig_bytes = read_personal_signature_image_bytes(personal_signature)
            signature_data = image_bytes_to_data_url(raw_sig_bytes)
        signature_type = 'personal'
        if not signer_title and personal_signature.title:
            signer_title = personal_signature.title

    if not signature_data or not str(signature_data).strip():
        raise ValidationError({'signature': 'A signature is required to sign this document.'})

    if stamp is None and stamp_id is not None:
        stamp = OrganizationStamp.objects.select_related('department').filter(pk=stamp_id).first()
        if stamp is None:
            raise ValidationError({'stampId': 'Organization stamp not found.'})

    stamp_image_data = ''
    if stamp is not None:
        if not policies.can_manage_stamps(user, stamp):
            raise PermissionDenied('Only CEO or Admin users may apply organization stamps.')
        if not stamp.is_active:
            raise ValidationError({'stampId': 'Selected organization stamp is inactive.'})
        if not policies.can_use_stamp(user, stamp, document=document):
            raise ValidationError({'stampId': 'Department stamp does not match the document department.'})
        raw_stamp_bytes = read_stamp_image_bytes(stamp)
        stamp_image_data = image_bytes_to_data_url(raw_stamp_bytes)

    try:
        doc_hash = calculate_file_hash(document.file)
    except Exception:
        doc_hash = 'unknown'

    ip = get_client_ip(request)

    sig = DocumentSignature.objects.create(
        document=document,
        signer=user,
        signer_title=signer_title,
        signature_image_data=signature_data,
        signature_type=signature_type,
        personal_signature=personal_signature,
        stamp=stamp,
        stamp_image_data=stamp_image_data,
        document_hash=doc_hash,
        notes=notes,
        ip_address=ip,
    )

    # Mark any pending requests for this user as signed
    SignatureRequest.objects.filter(document=document, assigned_to=user, status='pending').update(
        status='signed', completed_at=timezone.now()
    )

    # Update document status to approved if it was in review
    if document.status == 'review':
        document.status = 'approved'
        document.save(update_fields=['status'])

    log_enterprise_action(
        user,
        'sign',
        document,
        request,
        f'ລາຍເຊັນ Digital Signature ບົນເອກະສານ: {document.title} (Cert: {sig.certificate_id})',
    )
    notification_service.notify_signature_completed(sig)

    return sig


def save_user_signature(user, signature_data, title=''):
    """ບັນທຶກ ຫຼື ອັບເດດລາຍເຊັນປະຈຳຕົວຂອງ user"""
    saved_sig, _ = SavedSignature.objects.update_or_create(
        user=user, defaults={'signature_data_url': signature_data, 'title': title}
    )
    return saved_sig


@transaction.atomic
def create_signature_request_for_assignee(document, requester, assigned_to, message='', request=None):
    """Create a SignatureRequest for an assigned signer and record an audit log entry."""
    sig_req = SignatureRequest.objects.create(
        document=document,
        requester=requester,
        assigned_to=assigned_to,
        message=message,
    )
    log_enterprise_action(
        requester, 'share', document, request, f'ສົ່ງຄຳຮ້ອງຂໍລາຍເຊັນຫາ {assigned_to.username} ສຳລັບ: {document.title}'
    )
    notification_service.notify_signature_requested(sig_req)
    return sig_req


@transaction.atomic
def create_signature_request(document, requester, form, request=None):
    """ສ້າງຄຳຮ້ອງຂໍເຊັນເອກະສານຫາສະມາຊິກໃນທີມ"""
    sig_req = form.save(commit=False)
    sig_req.document = document
    sig_req.requester = requester
    sig_req.save()

    log_enterprise_action(
        requester, 'share', document, request, f'ສົ່ງຄຳຮ້ອງຂໍລາຍເຊັນຫາ {sig_req.assigned_to.username} ສຳລັບ: {document.title}'
    )
    notification_service.notify_signature_requested(sig_req)
    return sig_req


@transaction.atomic
def decline_signature_request(sig_req, user=None, reason='', request=None):
    """Decline a pending signature request and record an audit log entry."""
    sig_req.status = 'declined'
    sig_req.completed_at = timezone.now()
    sig_req.save(update_fields=['status', 'completed_at'])
    actor = user or sig_req.assigned_to
    detail = f'ປະຕິເສດການເຊັນເອກະສານ: {sig_req.document.title}'
    if reason:
        detail = f'{detail} ({reason})'
    log_enterprise_action(actor, 'decline', sig_req.document, request, detail)
    notification_service.notify_signature_declined(sig_req, reason=reason)
    return sig_req
