import logging
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.contrib.auth.models import User
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Q

from documents.models import Notification

logger = logging.getLogger(__name__)
_EMAIL_EXECUTOR = ThreadPoolExecutor(max_workers=2, thread_name_prefix='dms-email')


def _site_url():
    return getattr(settings, 'SITE_URL', 'http://localhost:8000').rstrip('/')


def _deliver_email_now(subject, message, recipient_emails):
    """Send an email via Django's configured backend without propagating transport errors."""
    if not recipient_emails:
        return

    smtp_backend = 'django.core.mail.backends.smtp.EmailBackend'
    if getattr(settings, 'EMAIL_BACKEND', smtp_backend) == smtp_backend and not getattr(settings, 'EMAIL_HOST_USER', ''):
        return

    from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', None) or 'noreply@dms-pro.local'
    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=from_email,
            recipient_list=recipient_emails,
            fail_silently=False,
        )
    except Exception as exc:
        logger.warning('Failed to send notification email: %s', exc)


def queue_email(subject, message, recipient_emails):
    """Schedule email delivery after the current DB transaction commits."""
    emails = [email.strip() for email in recipient_emails if email and email.strip()]
    if not emails:
        return

    def _dispatch():
        if getattr(settings, 'NOTIFICATIONS_EMAIL_ASYNC', True):
            _EMAIL_EXECUTOR.submit(_deliver_email_now, subject, message, emails)
        else:
            _deliver_email_now(subject, message, emails)

    transaction.on_commit(_dispatch)


def create_notification(recipient, notification_type, title, message='', actor=None, document=None):
    """Persist an in-app/SSE notification unless the actor is the recipient."""
    if not recipient or (actor is not None and recipient.pk == actor.pk):
        return None
    return Notification.objects.create(
        recipient=recipient,
        actor=actor,
        notification_type=notification_type,
        title=title,
        message=message,
        document=document,
    )


def notify_document_uploaded(document):
    """Notify administrators in-app and via email when a new document is uploaded."""
    admins = User.objects.filter(
        Q(is_staff=True) | Q(is_superuser=True),
        is_active=True,
    ).exclude(pk=document.uploaded_by_id).distinct()

    title = f'ເອກະສານໃໝ່: {document.title}'
    msg = (
        f'{document.uploaded_by.username} ໄດ້ອັບໂຫຼດເອກະສານໃໝ່ '
        f'({document.get_confidentiality_display()})'
    )
    for admin_user in admins:
        create_notification(
            recipient=admin_user,
            notification_type='doc_upload',
            title=title,
            message=msg,
            actor=document.uploaded_by,
            document=document,
        )

    admin_emails = list(admins.exclude(email='').values_list('email', flat=True))
    if admin_emails:
        email_body = (
            f'ຜູ້ໃຊ້ {document.uploaded_by.username} ໄດ້ອັບໂຫຼດເອກະສານໃໝ່\n\n'
            f'ຊື່ເອກະສານ: {document.title}\n'
            f'ໝວດໝູ່: {document.category.name if document.category else "ບໍ່ມີ"}\n'
            f'ສະຖານະ: {document.get_status_display()}\n'
            f'ລະດັບຄວາມລັບ: {document.get_confidentiality_display()}\n'
            f'ເຂົ້າເບິ່ງໃນລະບົບ: {_site_url()}/detail/{document.pk}/\n'
        )
        queue_email(f'[DMS Pro] ມີເອກະສານໃໝ່: {document.title}', email_body, admin_emails)


def notify_signature_requested(sig_req):
    """Notify the assigned signer via SSE/in-app and email."""
    doc = sig_req.document
    title = f'ຄຳຮ້ອງຂໍລາຍເຊັນ: {doc.title}'
    msg = sig_req.message or f'{sig_req.requester.username} ຂໍໃຫ້ທ່ານເຊັນເອກະສານ "{doc.title}"'
    create_notification(
        recipient=sig_req.assigned_to,
        notification_type='sig_request',
        title=title,
        message=msg,
        actor=sig_req.requester,
        document=doc,
    )

    if sig_req.assigned_to.email:
        email_body = (
            f'ສະບາຍດີ {sig_req.assigned_to.username},\n\n'
            f'{sig_req.requester.username} ໄດ້ສົ່ງຄຳຮ້ອງຂໍໃຫ້ທ່ານເຊັນເອກະສານ: {doc.title}\n'
            f'ຂໍ້ຄວາມ: {sig_req.message or "-"}\n\n'
            f'ເຂົ້າເຊັນໃນລະບົບ: {_site_url()}/signatures/sign/{doc.pk}/\n'
        )
        queue_email(f'[DMS Pro] ຄຳຮ້ອງຂໍເຊັນເອກະສານ: {doc.title}', email_body, [sig_req.assigned_to.email])


def notify_signature_completed(doc_sig):
    """Notify the document owner when a digital signature is completed."""
    doc = doc_sig.document
    owner = doc.uploaded_by
    title = f'ເອກະສານຖືກເຊັນແລ້ວ: {doc.title}'
    msg = f'{doc_sig.signer.username} ໄດ້ເຊັນເອກະສານ "{doc.title}" (Cert: {doc_sig.certificate_id})'
    create_notification(
        recipient=owner,
        notification_type='sig_signed',
        title=title,
        message=msg,
        actor=doc_sig.signer,
        document=doc,
    )

    if owner.email and owner.pk != doc_sig.signer_id:
        email_body = (
            f'ເອກະສານ "{doc.title}" ໄດ້ຮັບການເຊັນແລ້ວໂດຍ {doc_sig.signer.username}\n'
            f'ລະຫັດໃບຢັ້ງຢືນ: {doc_sig.certificate_id}\n\n'
            f'ກວດສອບໃບຢັ້ງຢືນ: {_site_url()}/signatures/certificate/{doc_sig.certificate_id}/\n'
        )
        queue_email(f'[DMS Pro] ເອກະສານຖືກເຊັນແລ້ວ: {doc.title}', email_body, [owner.email])


def notify_signature_declined(sig_req, reason=''):
    """Notify the requester when a signature request is declined."""
    doc = sig_req.document
    title = f'ປະຕິເສດການເຊັນ: {doc.title}'
    msg = f'{sig_req.assigned_to.username} ປະຕິເສດການເຊັນ "{doc.title}"'
    if reason:
        msg = f'{msg} — ເຫດຜົນ: {reason}'

    create_notification(
        recipient=sig_req.requester,
        notification_type='sig_declined',
        title=title,
        message=msg,
        actor=sig_req.assigned_to,
        document=doc,
    )

    if sig_req.requester.email and sig_req.requester_id != sig_req.assigned_to_id:
        email_body = (
            f'{sig_req.assigned_to.username} ໄດ້ປະຕິເສດການເຊັນເອກະສານ "{doc.title}"\n'
            f'ເຫດຜົນ: {reason or "-"}\n\n'
            f'ເບິ່ງລາຍລະອຽດ: {_site_url()}/detail/{doc.pk}/\n'
        )
        queue_email(f'[DMS Pro] ປະຕິເສດການເຊັນ: {doc.title}', email_body, [sig_req.requester.email])


def notify_document_commented(comment):
    """Notify the document owner when another user adds a comment."""
    doc = comment.document
    create_notification(
        recipient=doc.uploaded_by,
        notification_type='doc_comment',
        title=f'ຄຳເຫັນໃໝ່ໃນ: {doc.title}',
        message=f'{comment.user.username}: {comment.comment[:120]}',
        actor=comment.user,
        document=doc,
    )
