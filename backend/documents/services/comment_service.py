from ..models import DocumentComment
from services.audit_service import log_enterprise_action
from services import notification_service


def add_document_comment(document, user, text, request=None):
    """ເພີ່ມຄຳເຫັນໃສ່ເອກະສານ"""
    if not text:
        return None
    comment = DocumentComment.objects.create(
        document=document,
        user=user,
        comment=text
    )
    log_enterprise_action(user, 'comment', document, request, f'ເພີ່ມຄຳເຫັນໃນເອກະສານ: {document.title}')
    notification_service.notify_document_commented(comment)
    return comment


def delete_document_comment(comment, user):
    """ລົບຄຳເຫັນຖ້າເປັນເຈົ້າຂອງ ຫຼື staff"""
    if user == comment.user or user.is_staff or user.is_superuser:
        comment.delete()
        return True
    return False
