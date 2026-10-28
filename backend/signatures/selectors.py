from .models import DocumentSignature, SignatureRequest, SavedSignature


def get_pending_signature_requests(user):
    """ດຶງລາຍການຄຳຮ້ອງຂໍເຊັນທີ່ຖືກມອບໝາຍໃຫ້ user (Pending)"""
    return SignatureRequest.objects.filter(
        assigned_to=user,
        status='pending'
    ).select_related('document', 'requester')


def get_user_completed_signatures(user):
    """ດຶງລາຍການເອກະສານທີ່ user ໄດ້ເຊັນສຳເລັດແລ້ວ"""
    return DocumentSignature.objects.filter(
        signer=user
    ).select_related('document').order_by('-signed_at')


def get_user_sent_signature_requests(user):
    """ດຶງລາຍການຄຳຮ້ອງຂໍເຊັນທີ່ user ສົ່ງຫາຄົນອື່ນ"""
    return SignatureRequest.objects.filter(
        requester=user
    ).select_related('document', 'assigned_to').order_by('-created_at')


def get_user_saved_signature(user):
    """ດຶງລາຍເຊັນປະຈຳຕົວທີ່ບັນທຶກໄວ້ຂອງ user"""
    return SavedSignature.objects.filter(user=user).first()


def get_signature_by_certificate_id(certificate_id):
    """ດຶງ DocumentSignature ຕາມ Certificate ID ສຳລັບໜ້າກວດສອບ"""
    return DocumentSignature.objects.select_related(
        'document', 'signer'
    ).filter(certificate_id=certificate_id).first()


def get_signature_request_by_id(request_id, user):
    """ດຶງ SignatureRequest ຕາມ ID ສຳລັບ user ທີ່ໄດ້ຮັບມອບໝາຍ"""
    return SignatureRequest.objects.filter(
        pk=request_id,
        assigned_to=user
    ).first()
