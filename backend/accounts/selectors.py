from django.contrib.auth.models import User
from .models import Department, UserTwoFactor


def get_user_by_id(user_id):
    """Fetch a user record by primary key, or return None if not found."""
    return User.objects.filter(id=user_id).first()


def get_user_by_username(username):
    """Fetch a user record by username, or return None if not found."""
    return User.objects.filter(username=username).first()


def get_user_by_email(email):
    """Fetch a unique user record by case-insensitive email, or return None."""
    cleaned = (email or '').strip()
    if not cleaned:
        return None
    try:
        return User.objects.get(email__iexact=cleaned)
    except (User.DoesNotExist, User.MultipleObjectsReturned):
        return None


def get_user_by_username_or_email(identifier):
    """Fetch a user by exact username first, falling back to unique email."""
    cleaned = (identifier or '').strip()
    if not cleaned:
        return None
    user = User.objects.filter(username=cleaned).first()
    if user is not None:
        return user
    return get_user_by_email(cleaned)


def check_email_exists(email, exclude_user_id=None):
    """Return True if a non-empty email already belongs to another user."""
    cleaned = (email or '').strip()
    if not cleaned:
        return False
    queryset = User.objects.filter(email__iexact=cleaned)
    if exclude_user_id is not None:
        queryset = queryset.exclude(pk=exclude_user_id)
    return queryset.exists()


def get_all_users():
    """Return all users with department, role groups, and 2FA metadata preloaded."""
    return (
        User.objects.select_related('profile__department', 'two_factor')
        .prefetch_related('groups')
        .order_by('-date_joined')
    )


def get_all_departments():
    """Return all organizational departments ordered alphabetically."""
    return Department.objects.all().order_by('name')


def get_department_by_id(department_id):
    """Return a Department matching the given ID or None when invalid/missing."""
    try:
        parsed_id = int(department_id)
    except (TypeError, ValueError):
        return None
    return Department.objects.filter(pk=parsed_id).first()


def get_user_role(user):
    """Resolve the canonical DMS Pro role string for a user instance."""
    if user.is_superuser or user.is_staff:
        return 'admin'
    group_names = set(user.groups.values_list('name', flat=True))
    for role_key, group_name in (('ceo', 'CEO'), ('manager', 'Manager'), ('editor', 'Editor')):
        if group_name in group_names:
            return role_key
    return 'user'


def get_user_two_factor(user):
    """Return the UserTwoFactor record for a user if one exists."""
    return UserTwoFactor.objects.filter(user=user).first()


def check_username_exists(username):
    """Return True if a user with the given username already exists."""
    return User.objects.filter(username=username).exists()
