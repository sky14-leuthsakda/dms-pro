from django.contrib.auth.models import User
from .models import UserTwoFactor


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
    """Return all users ordered by most recently joined."""
    return User.objects.all().order_by('-date_joined')


def get_user_two_factor(user):
    """Return the UserTwoFactor record for a user if one exists."""
    return UserTwoFactor.objects.filter(user=user).first()


def check_username_exists(username):
    """Return True if a user with the given username already exists."""
    return User.objects.filter(username=username).exists()
