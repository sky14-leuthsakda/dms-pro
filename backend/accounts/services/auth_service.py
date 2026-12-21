import base64
import io
import logging
import pyotp
import qrcode
from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.models import Group, User
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

from .. import selectors
from ..models import UserProfile, UserTwoFactor
from services.audit_service import log_enterprise_action  # pyrefly: ignore [missing-import]

logger = logging.getLogger(__name__)

MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_DURATION = 15 * 60  # 15 minutes


def _normalize_lockout_key(identifier):
    """Resolve username or email to a canonical lowercased lockout cache key."""
    cleaned = (identifier or '').strip()
    if not cleaned:
        return ''
    user = selectors.get_user_by_username_or_email(cleaned)
    canonical = user.username if user else cleaned
    return canonical.strip().lower()


def is_account_locked(identifier):
    """Return True if the username or email is currently under a login lockout."""
    key = _normalize_lockout_key(identifier)
    if not key:
        return False
    return bool(cache.get(f'login_lockout_{key}'))


def lock_account(identifier):
    """Immediately place an account under login lockout using its canonical key."""
    key = _normalize_lockout_key(identifier)
    if not key:
        return
    cache.set(f'login_lockout_{key}', True, LOCKOUT_DURATION)


def record_failed_attempt(identifier):
    """Increment failed login attempts and lock the account when the limit is reached."""
    key = _normalize_lockout_key(identifier)
    if not key:
        return False, MAX_LOGIN_ATTEMPTS
    lockout_key = f'login_lockout_{key}'
    attempts_key = f'login_attempts_{key}'
    attempts = cache.get(attempts_key, 0) + 1
    cache.set(attempts_key, attempts, LOCKOUT_DURATION)

    if attempts >= MAX_LOGIN_ATTEMPTS:
        cache.set(lockout_key, True, LOCKOUT_DURATION)
        return True, 0

    remaining = MAX_LOGIN_ATTEMPTS - attempts
    return False, remaining


def record_failed_login(identifier):
    """Alias for record_failed_attempt supporting canonical username/email keys."""
    return record_failed_attempt(identifier)


def reset_login_attempts(identifier):
    """Clear the failed login attempt counter after a successful login."""
    key = _normalize_lockout_key(identifier)
    if not key:
        return
    cache.delete(f'login_attempts_{key}')


def clear_login_lockout(identifier):
    """Clear both failed login attempt counters and active lockout flags."""
    key = _normalize_lockout_key(identifier)
    if not key:
        return
    cache.delete(f'login_attempts_{key}')
    cache.delete(f'login_lockout_{key}')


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
    normalized_email = (email or '').strip().lower()
    if normalized_email and selectors.check_email_exists(normalized_email):
        raise ValidationError({'email': 'ອີເມວນີ້ມີຢູ່ໃນລະບົບແລ້ວ'})

    is_staff = (role == 'admin')
    user = User.objects.create_user(
        username=username,
        password=password,
        email=normalized_email,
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


VALID_ADMIN_ASSIGNABLE_ROLES = ('user', 'editor', 'manager', 'ceo', 'admin')
ROLE_GROUP_MAP = {'editor': 'Editor', 'manager': 'Manager', 'ceo': 'CEO'}


def create_user_by_admin(
    username,
    password,
    email='',
    first_name='',
    last_name='',
    role='user',
    department=None,
    actor=None,
    request=None,
):
    """Create a user account from Web Admin Console with password policy and department validation."""
    cleaned_username = (username or '').strip()
    if not cleaned_username:
        raise ValidationError({'username': 'ກະລຸນາປ້ອນຊື່ບັນຊີຜູ້ໃຊ້'})
    if selectors.check_username_exists(cleaned_username):
        raise ValidationError({'username': 'ຊື່ຜູ້ໃຊ້ນີ້ມີຢູ່ໃນລະບົບແລ້ວ'})

    normalized_email = (email or '').strip().lower()
    if normalized_email and selectors.check_email_exists(normalized_email):
        raise ValidationError({'email': 'ອີເມວນີ້ມີຢູ່ໃນລະບົບແລ້ວ'})

    cleaned_role = role if role in VALID_ADMIN_ASSIGNABLE_ROLES else 'user'
    candidate_user = User(
        username=cleaned_username,
        email=normalized_email,
        first_name=(first_name or '').strip(),
        last_name=(last_name or '').strip(),
    )
    validate_password(password, user=candidate_user)

    user = create_user_account(
        username=cleaned_username,
        password=password,
        email=normalized_email,
        first_name=(first_name or '').strip(),
        last_name=(last_name or '').strip(),
        role=cleaned_role,
        department=department,
    )
    log_account_action(
        actor or user,
        'edit',
        request,
        f'ສ້າງບັນຊີຜູ້ໃຊ້ {user.username} (Role: {cleaned_role})',
    )
    return user


def update_user_by_admin(
    target_user,
    first_name='',
    last_name='',
    email='',
    role='user',
    department=None,
    is_active=True,
    new_password='',
    reset_2fa=False,
    actor=None,
    request=None,
):
    """Update an existing non-superuser account's profile, role, department, status, or password."""
    if target_user.is_superuser:
        raise ValidationError({'non_field_errors': 'ບໍ່ສາມາດແກ້ໄຂບັນຊີ Superuser ຜ່ານໜ້ານີ້ໄດ້'})

    normalized_email = (email or '').strip().lower()
    if normalized_email and selectors.check_email_exists(normalized_email, exclude_user_id=target_user.pk):
        raise ValidationError({'email': 'ອີເມວນີ້ມີຢູ່ໃນລະບົບແລ້ວ'})

    cleaned_role = role if role in VALID_ADMIN_ASSIGNABLE_ROLES else 'user'
    if new_password:
        validate_password(new_password, user=target_user)
        target_user.set_password(new_password)

    target_user.first_name = (first_name or '').strip()
    target_user.last_name = (last_name or '').strip()
    target_user.email = normalized_email
    target_user.is_active = bool(is_active)
    target_user.is_staff = cleaned_role == 'admin'
    target_user.save()

    role_groups = list(Group.objects.filter(name__in=ROLE_GROUP_MAP.values()))
    if role_groups:
        target_user.groups.remove(*role_groups)

    target_group_name = ROLE_GROUP_MAP.get(cleaned_role)
    if target_group_name:
        group, _ = Group.objects.get_or_create(name=target_group_name)
        target_user.groups.add(group)

    UserProfile.objects.update_or_create(
        user=target_user,
        defaults={'department': department},
    )

    if reset_2fa:
        disable_user_two_factor(target_user)

    log_account_action(
        actor or target_user,
        'edit',
        request,
        f'ອັບເດດຂໍ້ມູນຜູ້ໃຊ້ {target_user.username} (Role: {cleaned_role})',
    )
    return target_user


def delete_user_account(user):
    """Delete a non-superuser account and return (success, username_or_error)."""
    if user.is_superuser:
        return False, "ບໍ່ສາມາດລົບ Superuser ໄດ້"
    username = user.username
    user.delete()
    return True, username


def update_user_profile(user, first_name, last_name, email):
    """Update the user's first name, last name, and unique normalized email address."""
    normalized_email = (email or '').strip().lower()
    if normalized_email and selectors.check_email_exists(normalized_email, exclude_user_id=user.pk):
        raise ValidationError({'email': 'ອີເມວນີ້ມີຢູ່ໃນລະບົບແລ້ວ'})

    user.first_name = first_name
    user.last_name = last_name
    user.email = normalized_email
    user.save()
    return user


def change_user_password(user, new_password, request=None):
    """Update a user's password after validation, clear lockouts, and log an audit entry."""
    validate_password(new_password, user=user)
    user.set_password(new_password)
    user.save(update_fields=['password'])
    clear_login_lockout(user.username)
    log_account_action(user, 'edit', request, f'{user.username} ປ່ຽນລະຫັດຜ່ານ')
    return user


def send_password_reset_email(user):
    """Synchronously send a password reset email, safely skipping unconfigured SMTP."""
    if not user or not user.email:
        return False

    if (
        getattr(settings, 'EMAIL_BACKEND', '') == 'django.core.mail.backends.smtp.EmailBackend'
        and not getattr(settings, 'EMAIL_HOST_USER', None)
    ):
        logger.info('Skipping password reset email for %s: EMAIL_HOST_USER is not configured.', user.username)
        return False

    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    site_url = getattr(settings, 'SITE_URL', 'http://localhost:8000').rstrip('/')
    reset_url = f'{site_url}/reset-password?uid={uid}&token={token}'

    subject = '[DMS Pro] ຄຳຂໍຣີເຊັດລະຫັດຜ່ານ (Password Reset)'
    message = (
        f'ສະບາຍດີ {user.get_full_name().strip() or user.username},\n\n'
        f'ພວກເຮົາໄດ້ຮັບຄຳຂໍຣີເຊັດລະຫັດຜ່ານສຳລັບບັນຊີ DMS Pro ຂອງທ່ານ.\n'
        f'ກະລຸນາໃຊ້ຂໍ້ມູນດ້ານລຸ່ມນີ້ເພື່ອຕັ້ງລະຫັດຜ່ານໃໝ່:\n\n'
        f'UID: {uid}\n'
        f'Token: {token}\n'
        f'Reset Link: {reset_url}\n\n'
        f'ຖ້າທ່ານບໍ່ໄດ້ຮ້ອງຂໍການຣີເຊັດນີ້ ກະລຸນາລະເວັ້ນອີເມວນີ້.'
    )

    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@dms-pro.local'),
            recipient_list=[user.email],
            fail_silently=False,
        )
        return True
    except Exception:
        logger.exception('Failed to send password reset email to %s.', user.email)
        return False


def request_password_reset(email):
    """Find an active user by email and trigger synchronous password reset delivery."""
    user = selectors.get_user_by_email(email)
    if user and user.is_active:
        return send_password_reset_email(user)
    return False


def confirm_password_reset(uid, token, new_password, request=None):
    """Verify uid/token, validate and save the new password, and clear any login lockout."""
    try:
        user_id = int(force_str(urlsafe_base64_decode(uid)))
        user = selectors.get_user_by_id(user_id)
    except (TypeError, ValueError, OverflowError):
        user = None

    if user is None or not user.is_active or not default_token_generator.check_token(user, token):
        raise ValidationError({'token': 'ລິ້ງ ຫຼື Token ຣີເຊັດລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ ຫຼື ໝົດອາຍຸແລ້ວ'})

    validate_password(new_password, user=user)
    user.set_password(new_password)
    user.save(update_fields=['password'])
    clear_login_lockout(user.username)
    log_account_action(user, 'edit', request, f'{user.username} ຣີເຊັດລະຫັດຜ່ານ')
    return user


def log_account_action(user, action, request=None, description=''):
    """Record an account-related event in the centralized enterprise audit log."""
    return log_enterprise_action(user, action, document=None, request=request, description=description)
