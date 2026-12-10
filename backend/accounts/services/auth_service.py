import io
import base64
import pyotp
import qrcode
from django.core.cache import cache
from django.contrib.auth import authenticate
from django.contrib.auth.models import User, Group
from ..models import UserTwoFactor
from services.audit_service import log_enterprise_action

MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_DURATION = 15 * 60  # 15 minutes


def is_account_locked(username):
    """ກວດສອບວ່າ username ນີ້ຖືກ lockout ຫຼື ບໍ່"""
    lockout_key = f'login_lockout_{username}'
    return bool(cache.get(lockout_key))


def record_failed_attempt(username):
    """ບັນທຶກຈຳນວນຄັ້ງທີ່ login ຜິດ, ຖ້າຄົບກຳນົດຈະ lock ບັນຊີ"""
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
    """ລ້າງປະຫວັດການ login ຜິດເມື່ອ login ສຳເລັດ"""
    attempts_key = f'login_attempts_{username}'
    cache.delete(attempts_key)


def authenticate_user(request, username, password):
    """ກວດສອບຄວາມຖືກຕ້ອງຂອງ username & password"""
    return authenticate(request, username=username, password=password)


def user_has_2fa_enabled(user):
    """ກວດສອບວ່າ user ເປີດໃຊ້ງານ 2FA ຫຼື ບໍ່"""
    two_factor = UserTwoFactor.objects.filter(user=user, is_enabled=True).first()
    return two_factor is not None


def setup_user_two_factor(user):
    """ສ້າງ ຫຼື ດຶງ 2FA Secret Key ສຳລັບ Setup"""
    two_factor, _ = UserTwoFactor.objects.get_or_create(
        user=user,
        defaults={'secret_key': pyotp.random_base32()}
    )
    return two_factor


def verify_two_factor_code(two_factor, code):
    """ກວດສອບລະຫັດ TOTP 6 ຕົວເລກ"""
    return two_factor.verify_code(code)


def enable_user_two_factor(two_factor):
    """ເປີດໃຊ້ງານ 2FA ຫຼັງຈາກຢືນຢັນລະຫັດຜ່ານແລ້ວ"""
    two_factor.is_enabled = True
    two_factor.save()


def disable_user_two_factor(user):
    """ປິດການໃຊ້ງານ 2FA"""
    UserTwoFactor.objects.filter(user=user).update(is_enabled=False)


def generate_qr_base64(uri):
    """ສ້າງ QR Code ເປັນ Base64 Image string"""
    img = qrcode.make(uri)
    buffer = io.BytesIO()
    img.save(buffer, format='PNG')
    return base64.b64encode(buffer.getvalue()).decode()


def can_access_dashboard(user):
    """ກວດສິດເຂົ້າ Dashboard ສຳລັບ Admin, Superuser ແລະ Manager"""
    if not user.is_authenticated:
        return False
    return user.is_staff or user.is_superuser or user.groups.filter(name='Manager').exists()


def get_post_login_page(user):
    """ເລືອກໜ້າຫຼັງ Login ຕາມສິດຂອງຜູ້ໃຊ້"""
    return 'dashboard' if can_access_dashboard(user) else 'document_list'


def create_user_account(username, password, email='', first_name='', last_name='', role='user'):
    """ສ້າງ User ໃໝ່ພ້ອມກຳນົດສິດ"""
    is_staff = (role == 'admin')
    user = User.objects.create_user(
        username=username,
        password=password,
        email=email,
        first_name=first_name,
        last_name=last_name,
        is_staff=is_staff
    )

    group_name = {'editor': 'Editor', 'manager': 'Manager'}.get(role)
    if group_name:
        group, _ = Group.objects.get_or_create(name=group_name)
        user.groups.add(group)

    return user


def delete_user_account(user):
    """ລົບ User Account (ຫ້າມລົບ Superuser)"""
    if user.is_superuser:
        return False, "ບໍ່ສາມາດລົບ Superuser ໄດ້"
    username = user.username
    user.delete()
    return True, username


def update_user_profile(user, first_name, last_name, email):
    """ອັບເດດຂໍ້ມູນໂປຣໄຟລ໌"""
    user.first_name = first_name
    user.last_name = last_name
    user.email = email
    user.save()
    return user


def log_account_action(user, action, request=None, description=''):
    """ບັນທຶກ Audit log ສຳລັບການກະທຳກ່ຽວກັບ Account"""
    return log_enterprise_action(user, action, document=None, request=request, description=description)
