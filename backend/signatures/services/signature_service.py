from django.utils import timezone
from ..models import DocumentSignature, SignatureRequest, SavedSignature
from services.crypto_service import calculate_file_hash
from services.audit_service import log_enterprise_action


def execute_document_signature(document, user, signature_data, signer_title='',
                               signature_type='draw', notes='', request=None):
    """
    Business Logic ສຳລັບການເຊັນ Digital Signature ບົນເອກະສານ:
    - ຄຳນວນ SHA-256 Hash ຈາກໄຟລ໌
    - ສ້າງ DocumentSignature record
    - ອັບເດດສະຖານະ SignatureRequest ທີ່ຄ້າງຢູ່
    - ຖ້າເອກະສານຢູ່ໃນສະຖານະ review ໃຫ້ປ່ຽນເປັນ approved
    - ບັນທຶກ Enterprise Audit Log
    """
    try:
        doc_hash = calculate_file_hash(document.file)
    except Exception:
        doc_hash = 'unknown'

    ip = None
    if request:
        ip = request.META.get('HTTP_X_FORWARDED_FOR', request.META.get('REMOTE_ADDR'))
        if ip:
            ip = ip.split(',')[0].strip()

    sig = DocumentSignature.objects.create(
        document=document,
        signer=user,
        signer_title=signer_title,
        signature_image_data=signature_data,
        signature_type=signature_type,
        document_hash=doc_hash,
        notes=notes,
        ip_address=ip
    )

    # Mark any pending requests for this user as signed
    SignatureRequest.objects.filter(
        document=document,
        assigned_to=user,
        status='pending'
    ).update(status='signed', completed_at=timezone.now())

    # Update document status to approved if it was in review
    if document.status == 'review':
        document.status = 'approved'
        document.save(update_fields=['status'])

    log_enterprise_action(
        user, 'share', document, request,
        f'ລາຍເຊັນ Digital Signature ບົນເອກະສານ: {document.title} (Cert: {sig.certificate_id})'
    )

    return sig


def save_user_signature(user, signature_data, title=''):
    """ບັນທຶກ ຫຼື ອັບເດດລາຍເຊັນປະຈຳຕົວຂອງ user"""
    saved_sig, _ = SavedSignature.objects.update_or_create(
        user=user,
        defaults={
            'signature_data_url': signature_data,
            'title': title
        }
    )
    return saved_sig


def create_signature_request(document, requester, form, request=None):
    """ສ້າງຄຳຮ້ອງຂໍເຊັນເອກະສານຫາສະມາຊິກໃນທີມ"""
    sig_req = form.save(commit=False)
    sig_req.document = document
    sig_req.requester = requester
    sig_req.save()

    log_enterprise_action(
        requester, 'share', document, request,
        f'ສົ່ງຄຳຮ້ອງຂໍລາຍເຊັນຫາ {sig_req.assigned_to.username} ສຳລັບ: {document.title}'
    )
    return sig_req


def decline_signature_request(sig_req):
    """ປະຕິເສດຄຳຮ້ອງຂໍເຊັນເອກະສານ"""
    sig_req.status = 'declined'
    sig_req.completed_at = timezone.now()
    sig_req.save()
    return sig_req
