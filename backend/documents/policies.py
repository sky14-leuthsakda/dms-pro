from django.db.models import Q

from .models import Document, DocumentTemplate


def is_admin(user):
    """Return True if the user is an authenticated staff user or superuser."""
    return bool(user and user.is_authenticated and (user.is_staff or user.is_superuser))


def is_ceo(user):
    """Return True if the user belongs to the CEO executive group."""
    return bool(user and user.is_authenticated and user.groups.filter(name='CEO').exists())


def is_manager(user):
    """Return True if the user belongs to the Manager group."""
    return bool(user and user.is_authenticated and user.groups.filter(name='Manager').exists())


def is_editor(user):
    """Return True if the user belongs to the Editor group."""
    return bool(user and user.is_authenticated and user.groups.filter(name='Editor').exists())


def get_user_department_id(user):
    """Return the user's assigned Department primary key, or None if unassigned."""
    if not user or not user.is_authenticated:
        return None
    profile = getattr(user, 'profile', None)
    return profile.department_id if profile else None


def _is_assigned_signer(user, document):
    """Return True if the user has a signature request or signature record on the document."""
    return (
        document.signature_requests.filter(assigned_to=user).exists()
        or document.signatures.filter(signer=user).exists()
    )


def can_view_document(user, document):
    """Evaluate Space Scope and confidentiality access for a single Document."""
    if not user or not user.is_authenticated or document is None:
        return False

    if document.is_deleted:
        return is_admin(user) or document.uploaded_by_id == user.id

    if is_admin(user) or is_ceo(user):
        return True

    if document.uploaded_by_id == user.id or _is_assigned_signer(user, document):
        return True

    if document.status == 'draft':
        return False

    if document.confidentiality == 'public':
        return True

    user_dept_id = get_user_department_id(user)
    if document.confidentiality == 'internal':
        if document.department_id is None:
            return True
        return document.department_id == user_dept_id

    if document.confidentiality == 'confidential':
        return (
            is_manager(user)
            and document.department_id is not None
            and document.department_id == user_dept_id
        )

    return False


def scope_documents_for_user(user, queryset=None):
    """Filter a Document queryset down to records the user is permitted to view."""
    if queryset is None:
        queryset = Document.objects.filter(is_deleted=False)

    if not user or not user.is_authenticated:
        return queryset.none()

    if is_admin(user) or is_ceo(user):
        return queryset

    user_dept_id = get_user_department_id(user)
    owner_or_signer = (
        Q(uploaded_by=user)
        | Q(signature_requests__assigned_to=user)
        | Q(signatures__signer=user)
    )
    non_draft = ~Q(status='draft')
    public_q = Q(confidentiality='public') & non_draft

    if user_dept_id is not None:
        internal_q = (
            Q(confidentiality='internal')
            & non_draft
            & (Q(department_id=user_dept_id) | Q(department__isnull=True))
        )
    else:
        internal_q = Q(confidentiality='internal') & non_draft & Q(department__isnull=True)

    combined = owner_or_signer | public_q | internal_q
    if is_manager(user) and user_dept_id is not None:
        combined |= Q(confidentiality='confidential') & non_draft & Q(department_id=user_dept_id)

    return queryset.filter(combined).distinct()


def can_upload_document(user):
    """Return True if the authenticated user is allowed to upload documents."""
    return bool(user and user.is_authenticated)


def can_edit_document(user, document):
    """Return True if the user may edit or soft-delete the given document."""
    if not user or not user.is_authenticated or document is None:
        return False
    if is_admin(user) or document.uploaded_by_id == user.id:
        return True
    user_dept_id = get_user_department_id(user)
    return (
        is_manager(user)
        and document.department_id is not None
        and document.department_id == user_dept_id
    )


def can_permanent_delete_document(user, document):
    """Return True if the user may permanently purge a soft-deleted document."""
    if not user or not user.is_authenticated or document is None:
        return False
    return is_admin(user) or document.uploaded_by_id == user.id


def can_share_document(user, document):
    """Return True if the user may generate an external public share link."""
    if not can_view_document(user, document) or document.is_deleted:
        return False
    if document.confidentiality == 'restricted' and not is_admin(user):
        return False
    if is_admin(user) or is_ceo(user) or document.uploaded_by_id == user.id or is_editor(user):
        return True
    user_dept_id = get_user_department_id(user)
    return (
        is_manager(user)
        and document.department_id is not None
        and document.department_id == user_dept_id
    )


def can_view_audit_logs(user):
    """Return True if the user is authorized to view or export audit logs."""
    return is_admin(user) or is_ceo(user) or is_manager(user)


def scope_templates_for_user(user, queryset=None):
    """Return active organization and department templates visible to the user."""
    if queryset is None:
        queryset = DocumentTemplate.objects.filter(is_active=True)

    if not user or not user.is_authenticated:
        return queryset.none()

    if is_admin(user) or is_ceo(user):
        return queryset

    user_dept_id = get_user_department_id(user)
    if user_dept_id is not None:
        return queryset.filter(Q(department__isnull=True) | Q(department_id=user_dept_id))
    return queryset.filter(department__isnull=True)


def can_view_template(user, template):
    """Return True if the user may view and download the given template."""
    if not user or not user.is_authenticated or template is None or not template.is_active:
        return False
    if is_admin(user) or is_ceo(user) or template.department_id is None:
        return True
    return template.department_id == get_user_department_id(user)
