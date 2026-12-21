import io
import zipfile
from pypdf import PdfReader
from django.conf import settings
from django.core.mail import send_mail
from django.contrib.auth.models import User
from django.db import transaction
from django.utils import timezone
from ..models import Document, DocumentFavorite, DocumentVersion, Category
from .. import policies
from services.audit_service import log_enterprise_action


def can_user_edit_document(user, document):
    """Delegate edit/delete authorization to centralized document policies."""
    return policies.can_edit_document(user, document)


def can_user_upload(user):
    """Delegate upload authorization to centralized document policies."""
    return policies.can_upload_document(user)


def extract_pdf_text(document):
    """ດຶງຂໍ້ຄວາມທັງໝົດອອກຈາກ PDF Stream ສຳລັບ Full-text search"""
    if document.file_extension() != '.pdf':
        return ''
    try:
        file_bytes = document.file.read()
        reader = PdfReader(io.BytesIO(file_bytes))
        text = ''
        for page in reader.pages:
            text += page.extract_text() or ''
        return text
    except Exception:
        return ''


def notify_admins_new_document(document):
    """ສົ່ງ email ແຈ້ງ admin ທຸກຄົນ ເມື່ອມີເອກະສານໃໝ່ upload"""
    admin_emails = list(
        User.objects.filter(is_staff=True).exclude(email='').values_list('email', flat=True)
    )
    if not admin_emails:
        return

    try:
        send_mail(
            subject=f'[DMS Pro] ມີເອກະສານໃໝ່: {document.title}',
            message=(
                f'ຜູ້ໃຊ້ {document.uploaded_by.username} ໄດ້ອັບໂຫຼດເອກະສານໃໝ່\n\n'
                f'ຊື່ເອກະສານ: {document.title}\n'
                f'ໝວດໝູ່: {document.category.name if document.category else "ບໍ່ມີ"}\n'
                f'ສະຖານະ: {document.get_status_display()}\n'
                f'ລະດັບຄວາມລັບ: {document.get_confidentiality_display()}\n'
                f'ວັນທີ: {document.created_at.strftime("%d/%m/%Y %H:%M")}\n\n'
                f'ເຂົ້າລະບົບເພື່ອກວດເບິ່ງ: http://127.0.0.1:8000/'
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=admin_emails,
            fail_silently=True,
        )
    except Exception:
        pass


@transaction.atomic
def create_document(form, user, uploaded_file=None, request=None):
    """Business logic for uploading a new document and scoping it to the user's department."""
    document = form.save(commit=False)
    document.uploaded_by = user
    if document.department is None:
        profile = getattr(user, 'profile', None)
        if profile and profile.department_id:
            document.department_id = profile.department_id
    if uploaded_file:
        document.file_size = uploaded_file.size
    document.save()
    form.save_m2m()

    # Extract text from PDF
    document.extracted_text = extract_pdf_text(document)
    document.save(update_fields=['extracted_text'])

    log_enterprise_action(user, 'upload', document, request, f'ອັບໂຫຼດເອກະສານ: {document.title}')
    notify_admins_new_document(document)
    return document


@transaction.atomic
def update_document(document, form, new_file=None, version_note='', user=None, request=None):
    """Business Logic ສຳລັບການແກ້ໄຂເອກະສານ ແລະ ສ້າງ Version ໃໝ່ອັດຕະໂນມັດຖ້າມີໄຟລ໌ໃໝ່"""
    old_file = document.file
    doc = form.save(commit=False)
    if new_file:
        doc.file_size = new_file.size
    doc.save()
    form.save_m2m()

    if new_file:
        last_version = document.versions.first()
        next_version_number = (last_version.version_number + 1) if last_version else 1
        note = version_note or f'ອັບເດດສະບັບ v{next_version_number}'
        DocumentVersion.objects.create(
            document=document,
            file=old_file,
            version_number=next_version_number,
            file_size=old_file.size if hasattr(old_file, 'size') else 0,
            note=note,
            edited_by=user,
        )
        document.extracted_text = extract_pdf_text(document)
        document.save(update_fields=['extracted_text'])

    log_enterprise_action(user, 'edit', document, request, f'ແກ້ໄຂເອກະສານ: {document.title}')
    return doc


@transaction.atomic
def soft_delete_document(document, user, request=None):
    """Soft Delete ຍ້າຍເອກະສານໄປຖັງຂີ້ເຫຍື້ອ"""
    document.is_deleted = True
    document.deleted_at = timezone.now()
    document.save(update_fields=['is_deleted', 'deleted_at'])
    log_enterprise_action(user, 'delete', document, request, f'ຍ້າຍເອກະສານໄປຖັງຂີ້ເຫຍື້ອ: {document.title}')


@transaction.atomic
def restore_document(document, user, request=None):
    """ກູ້ຄືນເອກະສານຈາກຖັງຂີ້ເຫຍື້ອ"""
    document.is_deleted = False
    document.deleted_at = None
    document.save(update_fields=['is_deleted', 'deleted_at'])
    log_enterprise_action(user, 'restore', document, request, f'ກູ້ຄືນເອກະສານ: {document.title}')


@transaction.atomic
def permanent_delete_document(document, user, request=None):
    """ລົບເອກະສານຖາວອນອອກຈາກລະບົບ"""
    title = document.title
    log_enterprise_action(user, 'perm_delete', None, request, f'ລົບເອກະສານຖາວອນ: {title}')
    document.delete()
    return title


def empty_trash_for_user(user, request=None):
    """ລ້າງຖັງຂີ້ເຫຍື້ອ"""
    if user.is_staff or user.is_superuser:
        count = Document.objects.filter(is_deleted=True).count()
        Document.objects.filter(is_deleted=True).delete()
    else:
        count = Document.objects.filter(is_deleted=True, uploaded_by=user).count()
        Document.objects.filter(is_deleted=True, uploaded_by=user).delete()

    log_enterprise_action(user, 'perm_delete', None, request, f'ລ້າງຖັງຂີ້ເຫຍື້ອຈຳນວນ {count} ລາຍການ')
    return count


def toggle_document_favorite(document, user):
    """ຕິດດາວ ຫຼື ຍົກເລີກຕິດດາວເອກະສານ"""
    fav = DocumentFavorite.objects.filter(user=user, document=document).first()
    if fav:
        fav.delete()
        favorited = False
    else:
        DocumentFavorite.objects.create(user=user, document=document)
        favorited = True

    total_favs = DocumentFavorite.objects.filter(user=user, document__is_deleted=False).count()
    return favorited, total_favs


def bulk_download_zip_archive(documents, user, request=None):
    """ສ້າງ ZIP file ໃນ Memory ຈາກຫຼາຍເອກະສານທີ່ເລືອກ"""
    buffer = io.BytesIO()
    valid_count = 0
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as zip_file:
        for doc in documents:
            if not doc.is_deleted and policies.can_view_document(user, doc):
                try:
                    file_data = doc.file.read()
                    zip_file.writestr(doc.filename(), file_data)
                    doc.download_count += 1
                    doc.save(update_fields=['download_count'])
                    valid_count += 1
                except Exception:
                    pass

    log_enterprise_action(user, 'download', None, request, f'ດາວໂຫຼດ Bulk ZIP ({valid_count} ໄຟລ໌)')
    buffer.seek(0)
    return buffer.getvalue()


def bulk_trash_documents(documents, user, request=None):
    """ຍ້າຍຫຼາຍເອກະສານພ້ອມກັນໄປຖັງຂີ້ເຫຍື້ອ"""
    count = 0
    for doc in documents:
        if can_user_edit_document(user, doc) and not doc.is_deleted:
            doc.is_deleted = True
            doc.deleted_at = timezone.now()
            doc.save(update_fields=['is_deleted', 'deleted_at'])
            count += 1
    log_enterprise_action(user, 'delete', None, request, f'ຍ້າຍ {count} ເອກະສານໄປຖັງຂີ້ເຫຍື້ອ')
    return count


def bulk_restore_documents(documents, user, request=None):
    """ກູ້ຄືນຫຼາຍເອກະສານພ້ອມກັນຈາກຖັງຂີ້ເຫຍື້ອ"""
    count = 0
    for doc in documents:
        if can_user_edit_document(user, doc) and doc.is_deleted:
            doc.is_deleted = False
            doc.deleted_at = None
            doc.save(update_fields=['is_deleted', 'deleted_at'])
            count += 1
    log_enterprise_action(user, 'restore', None, request, f'ກູ້ຄືນ {count} ເອກະສານ')
    return count


def bulk_assign_category(documents, category_id, user=None):
    """Bulk-assign category to active documents permitted for the requesting user."""
    category = Category.objects.filter(pk=category_id).first()
    if not category:
        return 0, None
    if user is None:
        updated = documents.filter(is_deleted=False).update(category=category)
        return updated, category

    editable_ids = [
        doc.pk
        for doc in documents.filter(is_deleted=False)
        if policies.can_edit_document(user, doc)
    ]
    if not editable_ids:
        return 0, category
    updated = Document.objects.filter(pk__in=editable_ids).update(category=category)
    return updated, category


def serve_document_content(document, is_download=False, user=None, request=None):
    """Read and decrypt document bytes while recording metrics and audit trail."""
    file_content = document.file.read()
    if is_download:
        document.download_count += 1
        document.save(update_fields=['download_count'])
        log_enterprise_action(user, 'download', document, request, f'ດາວໂຫຼດເອກະສານ: {document.title}')
    else:
        document.view_count += 1
        document.save(update_fields=['view_count'])
        if user is not None:
            log_enterprise_action(user, 'preview', document, request, f'ເບິ່ງເອກະສານ: {document.title}')
    return file_content


def serve_template_content(template, user=None, request=None):
    """Read and decrypt an organization template file and record the download audit log."""
    file_content = template.file.read()
    if user is not None:
        log_enterprise_action(user, 'download', None, request, f'ດາວໂຫຼດ Template: {template.title}')
    return file_content
