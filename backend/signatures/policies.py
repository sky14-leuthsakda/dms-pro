from documents.policies import get_user_department_id, is_admin, is_ceo


def can_manage_personal_signature(user, personal_sig=None):
    """Return True if the authenticated user can create or manage the personal signature."""
    if not user or not user.is_authenticated:
        return False
    if personal_sig is None:
        return True
    return personal_sig.user_id == user.pk


def can_view_stamps(user):
    """Return True only for CEO/Executive and Admin roles."""
    return is_admin(user) or is_ceo(user)


def can_manage_stamps(user, stamp=None):
    """Return True only for CEO/Executive and Admin roles."""
    return is_admin(user) or is_ceo(user)


def can_use_stamp(user, stamp, document=None):
    """Evaluate whether the user may apply an organization stamp to a document."""
    if not stamp or not stamp.is_active:
        return False
    if not can_manage_stamps(user, stamp):
        return False
    if (
        stamp.stamp_type == 'department'
        and document is not None
        and document.department_id is not None
    ):
        return stamp.department_id == document.department_id
    return True
