from datetime import timedelta
from django.utils import timezone
from ..models import DocumentShare
from services.audit_service import log_enterprise_action


def create_share_link(document, user, allow_download=False, expires_in_days=None, request=None):
    """Business Logic ສຳລັບການສ້າງ Share Link ເອກະສານ"""
    expires_at = None
    if expires_in_days and str(expires_in_days).isdigit() and int(expires_in_days) > 0:
        expires_at = timezone.now() + timedelta(days=int(expires_in_days))

    share = DocumentShare.objects.create(
        document=document,
        created_by=user,
        allow_download=allow_download,
        expires_at=expires_at
    )
    log_enterprise_action(user, 'share', document, request, f'ສ້າງລິ້ງແບ່ງປັນສຳລັບ: {document.title}')
    return share


def read_shared_file_content(share, is_download=False):
    """ອ່ານໄຟລ໌ຜ່ານ Share link ແລະ ອັບເດດ metrics"""
    document = share.document
    file_content = document.file.read()
    if is_download:
        document.download_count += 1
        document.save(update_fields=['download_count'])
    else:
        document.view_count += 1
        document.save(update_fields=['view_count'])
    return file_content
