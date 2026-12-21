from .models import DocumentSignature, SignatureRequest, SavedSignature


def get_pending_signature_requests(user):
    """Return pending signature requests assigned to the user for active documents."""
    return SignatureRequest.objects.filter(
        assigned_to=user,
        status='pending',
        document__is_deleted=False,
    ).select_related('document', 'document__category', 'document__department', 'document__uploaded_by', 'requester')


def get_user_completed_signatures(user):
    """ດຶງລາຍການເອກະສານທີ່ user ໄດ້ເຊັນສຳເລັດແລ້ວ"""
    return DocumentSignature.objects.filter(
        signer=user
    ).select_related('document').order_by('-signed_at')


def get_user_sent_signature_requests(user):
    """Return signature requests initiated by the user for active documents."""
    return SignatureRequest.objects.filter(
        requester=user,
        document__is_deleted=False,
    ).select_related('document', 'document__category', 'document__department', 'document__uploaded_by', 'assigned_to').order_by('-created_at')


def get_user_saved_signature(user):
    """ດຶງລາຍເຊັນປະຈຳຕົວທີ່ບັນທຶກໄວ້ຂອງ user"""
    return SavedSignature.objects.filter(user=user).first()


def get_signature_by_certificate_id(certificate_id):
    """ດຶງ DocumentSignature ຕາມ Certificate ID ສຳລັບໜ້າກວດສອບ"""
    return DocumentSignature.objects.select_related(
        'document', 'signer'
    ).filter(certificate_id=certificate_id).first()


def get_signature_request_by_id(request_id, user):
    """Return a SignatureRequest by ID assigned to the given user."""
    return SignatureRequest.objects.select_related(
        'document', 'requester', 'assigned_to'
    ).filter(
        pk=request_id,
        assigned_to=user,
        document__is_deleted=False,
    ).first()


def get_signature_request_detail(request_id):
    """Return a SignatureRequest with related document and participants."""
    return SignatureRequest.objects.select_related(
        'document', 'document__category', 'document__department', 'document__uploaded_by',
        'requester', 'assigned_to',
    ).filter(pk=request_id, document__is_deleted=False).first()
