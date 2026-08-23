from django.shortcuts import render, redirect
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.decorators import login_required
from django.core.cache import cache
import pyotp
import qrcode
import io
import base64
from documents.models import AuditLog
from django.contrib.auth.models import User
from django.contrib.admin.views.decorators import staff_member_required
from .models import UserTwoFactor

# ---- ຕັ້ງຄ່າ Rate Limiting ----
MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_DURATION = 15 * 60 

# function ຊ່ວຍບັນທຶກ log
def log_action(user, action, request=None, description=''):
    ip = None
    if request:
        ip = request.META.get('HTTP_X_FORWARDED_FOR', request.META.get('REMOTE_ADDR'))
        if ip: 
            # HTTP_X_FORWARDED_FOR ອາດມີຫຼາຍ IP ຄັ່ນດ້ວຍ comma (ຜ່ານ proxy ຫຼາຍຊັ້ນ) — ເອົາແຕ່ອັນທຳອິດ
            ip = ip.split(',')[0].strip()

        # ສ້າງ recoad ໃຫມ່ໃນຕາຕະລາງ AuditLog
    AuditLog.objects.create(
        user=user,
        action=action,
        description=description,
        ip_address=ip
    )

def user_login(request):
    if request.method == 'POST':
        username = request.POST['username']
        password = request.POST['password']

        # ---- ກວດວ່າ username ນີ້ຖືກລັອກຢູ່ບໍ ----
        lockout_key = f'login_lockout_{username}'
        if cache.get(lockout_key):
            return render(request, 'accounts/login.html', {
                'error': 'ບັນຊີນີ້ລັອກຊົ່ວຄາວ ເນື່ອງຈາກ login ຜິດຫລາຍເກີນໄປ - ກະລຸນາລອງໃຫມ່ພາຍຫລັງ 15 ນາທີ'
            })
        
        user = authenticate(request, username=username, password=password)
        if user is not None:

            # login ສຳເລັດ - ລ້າງຈຳນວນຄັ້ງທີ່ຜິດອອກ
            attempts_key = f'login_attempts_{username}'
            cache.delete(attempts_key)

            # ---- ຖ້າ user ນີ້ເປີດ 2FA ໄວ້ ບໍ່ login ທັນທີ, ໃຫ້ໄປຢືນຢັນ code ກ່ອນ ----
            two_factor = UserTwoFactor.objects.filter(user=user, is_enabled=True).first()
            if two_factor:
                request.session['pre_2fa_user_id'] = user.id
                return redirect('verify_2fa')

            login(request, user)
            # ບັນທຶກວ່າໃຜ login ເວລາໃດ
            log_action(user, 'login', request, f'{user.username} ເຂົ້າສູ່ລະບົບ')
            return redirect('document_list')
        else:
            # ---- login ຜິດ: ນັບຈຳນວນຄັ້ງ ----
            attempts_key = f'login_attempts_{username}'
            attempts = cache.get(attempts_key, 0) + 1
            cache.set(attempts_key, attempts, LOCKOUT_DURATION)

            if attempts >= MAX_LOGIN_ATTEMPTS:
                # ລັອກບັນຊີ
                cache.set(lockout_key, True, LOCKOUT_DURATION)
                return render(request, 'accounts/login.html', {
                    'error': f'ທ່ານ login ຜິດຄົບ {MAX_LOGIN_ATTEMPTS} ຄັ້ງແລ້ວ - ບັນຊີຖືກລັອກ 15 ນາທີ'
                })

            remaining = MAX_LOGIN_ATTEMPTS - attempts
            return render(request, 'accounts/login.html', {
                'error': f'ຊື່ຜູ້ໃຊ້ ຫລື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ (ເຫລືອ {remaining} ຄັ້ງ ກ່ອນຖືກລັອກ)'
            })
    return render(request, 'accounts/login.html')

def user_logout(request):

    # ບັນທຶກກ່ອນ logout ເພາະຖ້າ logout ແລ້ວຈະບໍ່ຮູ້ວ່າໃຜ
    log_action(request.user, 'logout', request, f'{request.user.username} ອອກຈາກລະບົບ')
    logout(request)
    return redirect('login')

# ສະເພາະ admin ເທົ່ານັ້ນທີ່ເຂົ້າໄດ້
@staff_member_required
def user_list(request):
    # ດຶງ user ທັງໝົດຈາກ database
    users = User.objects.all().order_by('-date_joined')
    return render(request, 'accounts/user_list.html', {'users': users})

@staff_member_required
def user_create(request):
    if request.method == 'POST':
        username = request.POST['username']
        password = request.POST['password']
        email = request.POST.get('email', '')
        is_staff = request.POST.get('is_staff', False)
        
        # ກວດວ່າ username ຊ້ຳບໍ່
        if User.objects.filter(username=username).exists():
            return render(request, 'accounts/user_create.html', {
                'error': 'ຊື່ຜູ້ໃຊ້ນີ້ມີຢູ່ແລ້ວ'
            })
        
        # ສ້າງ user ໃໝ່
        user = User.objects.create_user(
            username=username,
            password=password,
            email=email,
            is_staff=bool(is_staff)
        )
        return redirect('user_list')
    return render(request, 'accounts/user_create.html')

@staff_member_required
def user_delete(request, pk):
    user = User.objects.get(id=pk)
    if request.method == 'POST':
        user.delete()
        return redirect('user_list')
    return render(request, 'accounts/user_confirm_delete.html', {'user': user})

@login_required(login_url='/login/')
def profile(request):
    """ໜ້າໂປຣໄຟລ໌ — ສະແດງສະຖານະ 2FA ແລະ ປຸ່ມເປີດ/ປິດ"""
    two_factor = UserTwoFactor.objects.filter(user=request.user).first()
    is_2fa_enabled = two_factor.is_enabled if two_factor else False

    return render(request, 'accounts/profile.html', {
        'is_2fa_enabled': is_2fa_enabled,
    })

@login_required(login_url='/login/')
def setup_2fa(request):
    """ໜ້າຕັ້ງຄ່າເປີດໃຊ້ 2FA — ສະແດງ QR code ໃຫ້ scan"""
    two_factor, created = UserTwoFactor.objects.get_or_create(
        user=request.user,
        defaults={'secret_key': pyotp.random_base32()}
    )

    # ຖ້າເປີດຢູ່ແລ້ວ ບໍ່ຕ້ອງ setup ຊ້ຳ
    if two_factor.is_enabled:
        return redirect('profile')

    if request.method == 'POST':
        code = request.POST.get('code', '')
        if two_factor.verify_code(code):
            two_factor.is_enabled = True
            two_factor.save()
            return redirect('profile')
        else:
            error = 'ລະຫັດບໍ່ຖືກຕ້ອງ ກະລຸນາລອງໃໝ່'
            return render(request, 'accounts/setup_2fa.html', {
                'error': error,
                'qr_code': generate_qr_base64(two_factor.get_totp_uri())
            })

    return render(request, 'accounts/setup_2fa.html', {
        'qr_code': generate_qr_base64(two_factor.get_totp_uri())
    })


def generate_qr_base64(uri):
    """ແປງ TOTP URI ໃຫ້ເປັນຮູບ QR code, ຄືນຄ່າເປັນ base64 string (ໃສ່ໃນ HTML ໄດ້ໂດຍກົງ)"""
    img = qrcode.make(uri)
    buffer = io.BytesIO()
    img.save(buffer, format='PNG')
    return base64.b64encode(buffer.getvalue()).decode()


@login_required(login_url='/login/')
def disable_2fa(request):
    """ປິດການໃຊ້ 2FA"""
    if request.method == 'POST':
        UserTwoFactor.objects.filter(user=request.user).update(is_enabled=False)
    return redirect('profile')


def verify_2fa(request):
    """ໜ້າຢືນຢັນ code 2FA ຫຼັງ password ຖືກຕ້ອງແລ້ວ (ຂັ້ນຕອນທີ 2 ຂອງ login)"""
    user_id = request.session.get('pre_2fa_user_id')
    if not user_id:
        # ບໍ່ມີໃຜກຳລັງລໍ verify — ບໍ່ໃຫ້ເຂົ້າໜ້ານີ້ໂດຍກົງ
        return redirect('login')

    user = User.objects.get(id=user_id)
    two_factor = UserTwoFactor.objects.get(user=user)

    if request.method == 'POST':
        code = request.POST.get('code', '')
        if two_factor.verify_code(code):
            # code ຖືກຕ້ອງ — login ຈິງ ແລະ ລ້າງ session ຊົ່ວຄາວ
            del request.session['pre_2fa_user_id']
            login(request, user)
            log_action(user, 'login', request, f'{user.username} ເຂົ້າສູ່ລະບົບ (2FA)')
            return redirect('document_list')
        else:
            return render(request, 'accounts/verify_2fa.html', {
                'error': 'ລະຫັດບໍ່ຖືກຕ້ອງ ກະລຸນາລອງໃໝ່'
            })

    return render(request, 'accounts/verify_2fa.html')