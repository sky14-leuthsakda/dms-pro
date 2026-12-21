import io
import base64
import pyotp
import qrcode
from django.core.cache import cache
from django.contrib.auth import authenticate
from django.contrib.auth.models import User, Group
from ..models import UserProfile, UserTwoFactor
from services.audit_service import log_enterprise_action  # pyrefly: ignore [missing-import]

MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_DURATION = 15 * 60  # 15 minutes


def is_account_locked(username):
    """Return True if the username is currently under a login lockout."""
    lockout_key = f'login_lockout_{username}'
    return bool(cache.get(lockout_key))


def record_failed_attempt(username):
    """Increment failed login attempts and lock the account when the limit is reached."""
    lockout_key = f'login_lockout_{username}'
    attempts_key = f'login_attempts_{username}'
    attempts = cache.get(attempts_key, 0) + 1
    cache.set(attempts_key, attempts, LOCKOUT_DURATION)

    if attempts >= MAX_LOGIN_ATTEMPTS:
        cache.set(lockout_key, True, LOCKOUT_DURATION)
        return True, 0

    remaining = MAX_LOGIN_ATTEMPTS - attempts
    return False, remaining


def reset_login_attempts(username):
    """Clear the failed login attempt counter after a successful login."""
    attempts_key = f'login_attempts_{username}'
    cache.delete(attempts_key)


def authenticate_user(request, username, password):
    """Authenticate a user against Django's configured authentication backends."""
    return authenticate(request, username=username, password=password)


def user_has_2fa_enabled(user):
    """Return True when the user has an active TOTP 2FA configuration."""
    two_factor = UserTwoFactor.objects.filter(user=user, is_enabled=True).first()
    return two_factor is not None


def setup_user_two_factor(user):
    """Retrieve or initialize a UserTwoFactor record with a random Base32 secret."""
    two_factor, _ = UserTwoFactor.objects.get_or_create(
        user=user,
        defaults={'secret_key': pyotp.random_base32()}
    )
    return two_factor


def verify_two_factor_code(two_factor, code):
    """Validate a 6-digit TOTP verification code against the user's secret."""
    return two_factor.verify_code(code)


def enable_user_two_factor(two_factor):
    """Mark two-factor authentication as enabled after code verification."""
    two_factor.is_enabled = True
    two_factor.save()


def disable_user_two_factor(user):
    """Disable two-factor authentication for the given user."""
    UserTwoFactor.objects.filter(user=user).update(is_enabled=False)


def generate_qr_base64(uri):
    """Render an otpauth URI as a base64-encoded PNG QR code string."""
    img = qrcode.make(uri)
    buffer = io.BytesIO()
    # qrcode's PilImage saves as PNG by default without passing a format kwarg.
    img.save(buffer)
    return base64.b64encode(buffer.getvalue()).decode()


def can_access_dashboard(user):
    """Check whether the user has Admin, Superuser, Manager, or CEO dashboard access."""
    if not user.is_authenticated:
        return False
    return (
        user.is_staff
        or user.is_superuser
        or user.groups.filter(name__in=['Manager', 'CEO']).exists()
    )


def get_post_login_page(user):
    """Return the default landing route name based on the user's role."""
    return 'dashboard' if can_access_dashboard(user) else 'document_list'


def create_user_account(username, password, email='', first_name='', last_name='', role='user', department=None):
    """Create a user account with hashed password, role group, and optional department."""
    is_staff = (role == 'admin')
    user = User.objects.create_user(
        username=username,
        password=password,
        email=email,
        first_name=first_name,
        last_name=last_name,
        is_staff=is_staff
    )

    group_name = {'editor': 'Editor', 'manager': 'Manager', 'ceo': 'CEO'}.get(role)
    if group_name:
        group, _ = Group.objects.get_or_create(name=group_name)
        user.groups.add(group)

    if department is not None:
        UserProfile.objects.update_or_create(
            user=user,
            defaults={'department': department},
        )

    return user


def delete_user_account(user):
    """Delete a non-superuser account and return (success, username_or_error)."""
    if user.is_superuser:
        return False, "ບໍ່ສາມາດລົບ Superuser ໄດ້"
    username = user.username
    user.delete()
    return True, username


def update_user_profile(user, first_name, last_name, email):
    """Update the user's first name, last name, and email address."""
    user.first_name = first_name
    user.last_name = last_name
    user.email = email
    user.save()
    return user


def log_account_action(user, action, request=None, description=''):
    """Record an account-related event in the centralized enterprise audit log."""
    return log_enterprise_action(user, action, document=None, request=request, description=description)
