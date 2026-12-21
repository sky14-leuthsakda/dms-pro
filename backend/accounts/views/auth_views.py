from django.conf import settings
from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth import login, logout, update_session_auth_hash
from django.contrib.auth.decorators import login_required
from django.contrib.auth.forms import PasswordChangeForm
from django.contrib import messages
from django.contrib.admin.views.decorators import staff_member_required
from django.core.exceptions import ValidationError
from django.http import FileResponse, Http404, JsonResponse
from django.urls import reverse

from .. import selectors
from ..forms import ProfileImageForm
from ..models import UserProfile
from ..services import auth_service


def user_login(request):
    """Handle user login with brute-force rate limiting and optional 2FA handoff."""
    if request.user.is_authenticated:
        return redirect(auth_service.get_post_login_page(request.user))

    if request.method == 'POST':
        is_ajax = request.headers.get('x-requested-with') == 'XMLHttpRequest'
        username = request.POST.get('username', '').strip()
        password = request.POST.get('password', '')

        # 1. Check brute-force lockout before authenticating credentials.
        if auth_service.is_account_locked(username):
            error = 'ບັນຊີນີ້ຖືກລັອກຊົ່ວຄາວ ເນື່ອງຈາກ login ຜິດຫຼາຍເກີນໄປ — ກະລຸນາລອງໃໝ່ພາຍຫຼັງ 15 ນາທີ'
            if is_ajax:
                return JsonResponse({'error': error}, status=429)
            return render(request, 'accounts/login.html', {
                'error': error,
                'username': username,
            })

        # 2. Authenticate credentials against Django auth backends.
        user = auth_service.authenticate_user(request, username=username, password=password)
        if user is not None:
            # Clear failed attempt counter after valid credentials.
            auth_service.reset_login_attempts(username)

            # Defer full session login until TOTP verification succeeds.
            if auth_service.user_has_2fa_enabled(user):
                request.session['pre_2fa_user_id'] = user.id
                request.session['pre_2fa_backend'] = getattr(
                    user,
                    'backend',
                    settings.AUTHENTICATION_BACKENDS[0],
                )
                if is_ajax:
                    return JsonResponse({'redirect_url': reverse('verify_2fa')})
                return redirect('verify_2fa')

            login(request, user)
            auth_service.log_account_action(user, 'login', request, f'{user.username} ເຂົ້າສູ່ລະບົບ')
            messages.success(request, f'ສະບາຍດີ {user.username} — ເຂົ້າສູ່ລະບົບສຳເລັດ')
            landing_page = auth_service.get_post_login_page(user)
            if is_ajax:
                return JsonResponse({'redirect_url': reverse(landing_page)})
            return redirect(landing_page)
        else:
            # Record failed login attempt and apply lockout if threshold is reached.
            is_locked, remaining = auth_service.record_failed_attempt(username)
            if is_locked:
                error = f'ທ່ານ login ຜິດຄົບ {auth_service.MAX_LOGIN_ATTEMPTS} ຄັ້ງແລ້ວ — ບັນຊີຖືກລັອກ 15 ນາທີ'
                if is_ajax:
                    return JsonResponse({'error': error}, status=429)
                return render(request, 'accounts/login.html', {
                    'error': error,
                    'username': username,
                })

            credential_error = 'ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ'
            attempts_remaining = f'ເຫຼືອ {remaining} ຄັ້ງ ກ່ອນຖືກລັອກ'
            if is_ajax:
                return JsonResponse({
                    'credential_error': credential_error,
                    'attempts_remaining': attempts_remaining,
                }, status=400)
            return render(request, 'accounts/login.html', {
                'credential_error': credential_error,
                'attempts_remaining': attempts_remaining,
                'username': username,
            })

    return render(request, 'accounts/login.html')


def user_logout(request):
    """Log the sign-out event and terminate the current user session."""
    if request.user.is_authenticated:
        auth_service.log_account_action(request.user, 'logout', request, f'{request.user.username} ອອກຈາກລະບົບ')
    logout(request)
    messages.success(request, 'ອອກຈາກລະບົບສຳເລັດ')
    return redirect('login')


@staff_member_required
def user_list(request):
    """Display all user accounts for Admin/Staff management."""
    users = selectors.get_all_users()
    return render(request, 'accounts/user_list.html', {'users': users})


@staff_member_required
def user_create(request):
    """Create a new user account and assign its role (Admin/Staff only)."""
    if request.method == 'POST':
        username = request.POST.get('username', '').strip()
        first_name = request.POST.get('first_name', '').strip()
        last_name = request.POST.get('last_name', '').strip()
        email = request.POST.get('email', '').strip()
        password = request.POST.get('password', '')
        role = request.POST.get('role', 'user')

        if selectors.check_username_exists(username):
            return render(request, 'accounts/user_create.html', {
                'error': 'ຊື່ຜູ້ໃຊ້ນີ້ມີຢູ່ໃນລະບົບແລ້ວ',
                'username': username,
                'email': email,
                'first_name': first_name,
                'last_name': last_name,
            })

        if email and selectors.check_email_exists(email):
            return render(request, 'accounts/user_create.html', {
                'error': 'ອີເມວນີ້ມີຢູ່ໃນລະບົບແລ້ວ',
                'username': username,
                'email': email,
                'first_name': first_name,
                'last_name': last_name,
            })

        try:
            auth_service.create_user_account(
                username=username,
                password=password,
                email=email,
                first_name=first_name,
                last_name=last_name,
                role=role
            )
        except ValidationError:
            return render(request, 'accounts/user_create.html', {
                'error': 'ອີເມວນີ້ມີຢູ່ໃນລະບົບແລ້ວ',
                'username': username,
                'email': email,
                'first_name': first_name,
                'last_name': last_name,
            })
        messages.success(request, f'ສ້າງຜູ້ໃຊ້ "{username}" ສຳເລັດແລ້ວ')
        return redirect('user_list')

    return render(request, 'accounts/user_create.html')


@staff_member_required
def user_delete(request, pk):
    """Delete a non-superuser account after confirmation (Admin/Staff only)."""
    user = selectors.get_user_by_id(pk)
    if not user:
        raise Http404("User not found")

    if request.method == 'POST':
        success, msg = auth_service.delete_user_account(user)
        if success:
            messages.success(request, f'ລົບຜູ້ໃຊ້ "{msg}" ສຳເລັດແລ້ວ')
            return redirect('user_list')
        else:
            messages.error(request, msg)
            return redirect('user_list')

    return render(request, 'accounts/user_confirm_delete.html', {'user': user})


@login_required(login_url='/login/')
def profile(request):
    """Manage the authenticated user's profile, avatar, password, and 2FA status."""
    two_factor = selectors.get_user_two_factor(request.user)
    is_2fa_enabled = two_factor.is_enabled if two_factor else False
    user_profile, _ = UserProfile.objects.get_or_create(user=request.user)

    password_form = PasswordChangeForm(request.user)
    avatar_form = ProfileImageForm(instance=user_profile)

    if request.method == 'POST':
        action = request.POST.get('action')

        if action == 'update_profile':
            first_name = request.POST.get('first_name', '').strip()
            last_name = request.POST.get('last_name', '').strip()
            email = request.POST.get('email', '').strip()

            try:
                auth_service.update_user_profile(
                    user=request.user,
                    first_name=first_name,
                    last_name=last_name,
                    email=email
                )
            except ValidationError:
                messages.error(request, 'ອີເມວນີ້ມີຢູ່ໃນລະບົບແລ້ວ')
                return redirect('profile')
            messages.success(request, 'ອັບເດດຂໍ້ມູນໂປຣໄຟລ໌ສຳເລັດແລ້ວ')
            return redirect('profile')

        elif action == 'update_avatar':
            avatar_form = ProfileImageForm(
                request.POST,
                request.FILES,
                instance=user_profile,
            )
            if avatar_form.is_valid():
                previous_avatar = user_profile.avatar
                user_profile = avatar_form.save()
                if previous_avatar and previous_avatar.name != user_profile.avatar.name:
                    previous_avatar.delete(save=False)
                messages.success(request, 'ອັບເດດຮູບປະຈຳຕົວສຳເລັດແລ້ວ')
                return redirect('profile')

        elif action == 'change_password':
            password_form = PasswordChangeForm(request.user, request.POST)
            if password_form.is_valid():
                user = password_form.save()
                update_session_auth_hash(request, user)
                messages.success(request, 'ປ່ຽນລະຫັດຜ່ານສຳເລັດແລ້ວ')
                return redirect('profile')
            else:
                messages.error(request, 'ກະລຸນາກວດສອບລະຫັດຜ່ານທີ່ປ້ອນໃໝ່')

    return render(request, 'accounts/profile.html', {
        'is_2fa_enabled': is_2fa_enabled,
        'password_form': password_form,
        'user_profile': user_profile,
        'avatar_form': avatar_form,
    })


@login_required(login_url='/login/')
def profile_avatar(request):
    """Stream the authenticated user's avatar image with private no-store caching."""
    user_profile = UserProfile.objects.filter(user=request.user).first()
    if not user_profile or not user_profile.avatar:
        raise Http404("Profile image not found")

    response = FileResponse(user_profile.avatar.open('rb'))
    response['Cache-Control'] = 'private, no-store'
    return response


@login_required(login_url='/login/')
def setup_2fa(request):
    """Render TOTP QR setup and enable 2FA once a valid 6-digit code is confirmed."""
    two_factor = auth_service.setup_user_two_factor(request.user)

    if two_factor.is_enabled:
        return redirect('profile')

    if request.method == 'POST':
        code = request.POST.get('code', '').strip()
        if auth_service.verify_two_factor_code(two_factor, code):
            auth_service.enable_user_two_factor(two_factor)
            messages.success(request, 'ເປີດໃຊ້ງານ 2FA ສຳເລັດແລ້ວ!')
            return redirect('profile')
        else:
            error = 'ລະຫັດ 2FA ບໍ່ຖືກຕ້ອງ — ກະລຸນາກວດສອບ ແລະ ລອງໃໝ່'
            return render(request, 'accounts/setup_2fa.html', {
                'error': error,
                'qr_code': auth_service.generate_qr_base64(two_factor.get_totp_uri()),
                'secret_key': two_factor.secret_key
            })

    return render(request, 'accounts/setup_2fa.html', {
        'qr_code': auth_service.generate_qr_base64(two_factor.get_totp_uri()),
        'secret_key': two_factor.secret_key
    })


@login_required(login_url='/login/')
def disable_2fa(request):
    """Disable two-factor authentication for the authenticated user."""
    if request.method == 'POST':
        auth_service.disable_user_two_factor(request.user)
        messages.warning(request, 'ປິດການໃຊ້ງານ 2FA ຮຽບຮ້ອຍແລ້ວ')
    return redirect('profile')


def verify_2fa(request):
    """Verify the TOTP code for a pre-authenticated session and complete login."""
    user_id = request.session.get('pre_2fa_user_id')
    if not user_id:
        return redirect('login')

    user = selectors.get_user_by_id(user_id)
    if not user:
        return redirect('login')

    two_factor = selectors.get_user_two_factor(user)
    if not two_factor:
        return redirect('login')

    if request.method == 'POST':
        code = request.POST.get('code', '').strip()
        if auth_service.verify_two_factor_code(two_factor, code):
            del request.session['pre_2fa_user_id']
            backend = request.session.pop('pre_2fa_backend', None) or settings.AUTHENTICATION_BACKENDS[0]
            login(request, user, backend=backend)
            auth_service.log_account_action(user, 'login', request, f'{user.username} ເຂົ້າສູ່ລະບົບ (2FA)')
            messages.success(request, f'ສະບາຍດີ {user.username} — ເຂົ້າສູ່ລະບົບສຳເລັດ')
            return redirect(auth_service.get_post_login_page(user))
        else:
            return render(request, 'accounts/verify_2fa.html', {
                'error': 'ລະຫັດ 2FA ບໍ່ຖືກຕ້ອງ — ກະລຸນາກວດສອບໃນ App ແລ້ວລອງໃໝ່'
            })

    return render(request, 'accounts/verify_2fa.html')
