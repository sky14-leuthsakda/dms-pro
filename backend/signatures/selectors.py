from .models import (
    DocumentSignature,
    OrganizationStamp,
    PersonalSignature,
    SavedSignature,
    SignatureRequest,
)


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


def get_user_personal_signatures(user):
    """Return all saved personal signatures belonging to the given user."""
    return PersonalSignature.objects.filter(user=user).order_by('-is_default', '-updated_at')


def get_personal_signature_by_id(sig_id, user=None):
    """Return a PersonalSignature by ID, optionally scoped to its owner."""
    qs = PersonalSignature.objects.select_related('user').filter(pk=sig_id)
    if user is not None:
        qs = qs.filter(user=user)
    return qs.first()


def get_organization_stamps(stamp_type=None, department_id=None, active_only=None):
    """Return organization stamps optionally filtered by type, department, and active status."""
    qs = OrganizationStamp.objects.select_related('department', 'created_by').order_by('stamp_type', 'name')
    if stamp_type:
        qs = qs.filter(stamp_type=stamp_type)
    if department_id is not None and str(department_id) != '':
        qs = qs.filter(department_id=department_id)
    if active_only is True:
        qs = qs.filter(is_active=True)
    elif active_only is False:
        qs = qs.filter(is_active=False)
    return qs


def get_stamp_by_id(stamp_id):
    """Return an OrganizationStamp by ID with related department metadata."""
    return OrganizationStamp.objects.select_related('department', 'created_by').filter(pk=stamp_id).first()


def get_signature_by_certificate_id(certificate_id):
    """ດຶງ DocumentSignature ຕາມ Certificate ID ສຳລັບໜ້າກວດສອບ"""
    return DocumentSignature.objects.select_related(
        'document', 'signer', 'personal_signature', 'stamp'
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
