from django.contrib.auth.models import User
from .models import UserTwoFactor


def get_user_by_id(user_id):
    """Fetch a user record by primary key, or return None if not found."""
    return User.objects.filter(id=user_id).first()


def get_user_by_username(username):
    """Fetch a user record by username, or return None if not found."""
    return User.objects.filter(username=username).first()


def get_all_users():
    """Return all users ordered by most recently joined."""
    return User.objects.all().order_by('-date_joined')


def get_user_two_factor(user):
    """Return the UserTwoFactor record for a user if one exists."""
    return UserTwoFactor.objects.filter(user=user).first()


def check_username_exists(username):
    """Return True if a user with the given username already exists."""
    return User.objects.filter(username=username).exists()
