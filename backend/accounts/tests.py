import re
import uuid
from io import BytesIO
from tempfile import TemporaryDirectory
from unittest.mock import patch

import pyotp
from django.core import mail
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.core.management.base import CommandError
from cryptography.fernet import Fernet
from django.contrib.auth import authenticate
from django.contrib.auth.models import User, update_last_login
from django.test import Client, TestCase, TransactionTestCase, override_settings
from django.urls import reverse
from PIL import Image
from rest_framework.test import APIRequestFactory, force_authenticate

from api.v1.auth_views import (
    ChangePasswordAPIView,
    Disable2FAAPIView,
    LoginAPIView,
    MeAPIView,
    MeAvatarAPIView,
    PasswordResetConfirmAPIView,
    PasswordResetRequestAPIView,
    Setup2FAAPIView,
    Verify2FAAPIView,
)
from documents.models import AuditLog

from .models import Department, UserProfile
from . import selectors
from .services import auth_service


class AccountsTestCase(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = auth_service.create_user_account(
            username='acc_test_user',
            password='SecretPassword123!',
            email='acc@example.com',
            role='editor'
        )

    def test_user_creation_and_selector(self):
        self.assertTrue(selectors.check_username_exists('acc_test_user'))
        u = selectors.get_user_by_username('acc_test_user')
        self.assertIsNotNone(u)
        self.assertTrue(u.groups.filter(name='Editor').exists())

    def test_manager_role_can_view_dashboard_without_staff_access(self):
        manager = auth_service.create_user_account(
            username='acc_test_manager',
            password='SecretPassword123!',
            role='manager',
        )

        self.assertFalse(manager.is_staff)
        self.assertTrue(manager.groups.filter(name='Manager').exists())
        self.assertTrue(auth_service.can_access_dashboard(manager))
        manager_client = Client()
        manager_client.force_login(manager)
        self.assertEqual(
            manager_client.get(reverse('dashboard_metrics_api')).status_code,
            200,
        )

    def test_admin_and_superuser_can_view_dashboard(self):
        admin = auth_service.create_user_account(
            username='acc_test_admin',
            password='SecretPassword123!',
            role='admin',
        )
        superuser = User.objects.create_user(
            username='acc_test_superuser',
            password='SecretPassword123!',
            is_superuser=True,
        )

        self.assertTrue(auth_service.can_access_dashboard(admin))
        self.assertTrue(auth_service.can_access_dashboard(superuser))

    def test_login_redirects_by_role_for_regular_and_ajax_requests(self):
        regular_response = self.client.post('/login/', {
            'username': self.user.username,
            'password': 'SecretPassword123!',
        })
        self.assertRedirects(
            regular_response,
            reverse('document_list'),
            fetch_redirect_response=False,
        )
        self.assertNotContains(self.client.get('/'), 'href="/dashboard/"')

        manager = auth_service.create_user_account(
            username='acc_test_manager_login',
            password='SecretPassword123!',
            role='manager',
        )
        manager_client = Client()
        manager_response = manager_client.post(
            '/login/',
            {'username': manager.username, 'password': 'SecretPassword123!'},
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )
        self.assertEqual(manager_response.status_code, 200)
        self.assertEqual(manager_response.json()['redirect_url'], reverse('dashboard'))

        dashboard_response = manager_client.get('/')
        self.assertContains(dashboard_response, 'href="/dashboard/"')
        self.assertContains(dashboard_response, f'ສະບາຍດີ {manager.username}')
        self.assertEqual(manager_client.get(reverse('dashboard')).status_code, 200)

        admin = auth_service.create_user_account(
            username='acc_test_admin_login',
            password='SecretPassword123!',
            role='admin',
        )
        admin_response = Client().post(
            '/login/',
            {'username': admin.username, 'password': 'SecretPassword123!'},
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )
        self.assertEqual(admin_response.json()['redirect_url'], reverse('dashboard'))

    def test_two_factor_login_uses_role_landing_page(self):
        manager = auth_service.create_user_account(
            username='acc_test_manager_2fa',
            password='SecretPassword123!',
            role='manager',
        )
        two_factor = auth_service.setup_user_two_factor(manager)
        two_factor.is_enabled = True
        two_factor.save(update_fields=['is_enabled'])

        session = self.client.session
        session['pre_2fa_user_id'] = manager.pk
        session.save()

        with patch(
            'accounts.views.auth_views.auth_service.verify_two_factor_code',
            return_value=True,
        ):
            response = self.client.post(
                '/2fa/verify/',
                {'code': '123456'},
                follow=True,
            )

        self.assertEqual(response.redirect_chain[-1][0], reverse('dashboard'))
        self.assertContains(response, f'ສະບາຍດີ {manager.username}')

    def test_rate_limiting_service(self):
        username = 'dummy_brute_force'
        # 4 failed attempts: not locked
        for _ in range(4):
            is_locked, rem = auth_service.record_failed_attempt(username)
            self.assertFalse(is_locked)

        # 5th attempt: must be locked
        is_locked, rem = auth_service.record_failed_attempt(username)
        self.assertTrue(is_locked)
        self.assertTrue(auth_service.is_account_locked(username))

        # Reset attempts
        auth_service.reset_login_attempts(username)

    def test_ajax_login_failure_returns_generic_error_without_echoing_password(self):
        password = 'IncorrectPassword123!'
        response = self.client.post(
            '/login/',
            {'username': self.user.username, 'password': password},
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn('credential_error', response.json())
        self.assertNotIn(password, response.content.decode())

    def test_ajax_login_lockout_keeps_rate_limit_error(self):
        username = f'locked_{uuid.uuid4().hex}'
        response = None

        for _ in range(auth_service.MAX_LOGIN_ATTEMPTS):
            response = self.client.post(
                '/login/',
                {'username': username, 'password': 'wrong'},
                HTTP_X_REQUESTED_WITH='XMLHttpRequest',
            )

        self.assertEqual(response.status_code, 429)
        self.assertIn('ຖືກລັອກ', response.json()['error'])

    def test_login_and_logout_show_success_messages(self):
        login_response = self.client.post(
            '/login/',
            {'username': self.user.username, 'password': 'SecretPassword123!'},
            follow=True,
        )
        self.assertContains(login_response, f'ສະບາຍດີ {self.user.username}')
        self.assertContains(login_response, 'ເຂົ້າສູ່ລະບົບສຳເລັດ')
        self.assertContains(login_response, 'toast-success')

        logout_response = self.client.get('/logout/', follow=True)
        self.assertContains(logout_response, 'ອອກຈາກລະບົບສຳເລັດ')
        self.assertContains(logout_response, 'toast-success')

    def test_profile_image_upload_persists_and_appears_in_navigation(self):
        image_buffer = BytesIO()
        Image.new('RGB', (8, 8), color='blue').save(image_buffer, format='PNG')
        image_buffer.seek(0)
        avatar = SimpleUploadedFile(
            'avatar.png',
            image_buffer.read(),
            content_type='image/png',
        )

        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                self.client.force_login(self.user)
                response = self.client.post(
                    reverse('profile'),
                    {'action': 'update_avatar', 'avatar': avatar},
                    follow=True,
                )

                self.assertContains(response, 'ອັບເດດຮູບປະຈຳຕົວສຳເລັດແລ້ວ')
                user_profile = UserProfile.objects.get(user=self.user)
                self.assertTrue(user_profile.avatar.storage.exists(user_profile.avatar.name))
                self.assertContains(response, reverse('profile_avatar'))

    def test_profile_image_upload_rejects_non_image_files(self):
        self.client.force_login(self.user)
        response = self.client.post(
            reverse('profile'),
            {
                'action': 'update_avatar',
                'avatar': SimpleUploadedFile(
                    'not-an-image.png',
                    b'not an image',
                    content_type='image/png',
                ),
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'ຮູບພາບບໍ່ຖືກຕ້ອງ')
        self.assertFalse(UserProfile.objects.get(user=self.user).avatar)

    def test_two_factor_setup_service(self):
        two_factor = auth_service.setup_user_two_factor(self.user)
        self.assertIsNotNone(two_factor.secret_key)
        self.assertFalse(two_factor.is_enabled)

        # Test enable
        auth_service.enable_user_two_factor(two_factor)
        self.assertTrue(auth_service.user_has_2fa_enabled(self.user))

        # Test disable
        auth_service.disable_user_two_factor(self.user)
        self.assertFalse(auth_service.user_has_2fa_enabled(self.user))


class ProfileAvatarViewTests(TransactionTestCase):
    def test_avatar_is_streamed_only_to_authenticated_users(self):
        image_buffer = BytesIO()
        Image.new('RGB', (8, 8), color='blue').save(image_buffer, format='PNG')
        user = User.objects.create_user(
            username='avatar_view_user',
            password='SecretPassword123!',
        )

        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                user_profile = UserProfile.objects.create(user=user)
                user_profile.avatar.save(
                    'avatar.png',
                    ContentFile(image_buffer.getvalue()),
                    save=True,
                )
                client = Client()
                client.force_login(user)
                response = client.get(reverse('profile_avatar'))
                try:
                    self.assertEqual(response['Content-Type'], 'image/png')
                    self.assertEqual(response['Cache-Control'], 'private, no-store')
                finally:
                    response.close()

                self.assertEqual(
                    Client().get(reverse('profile_avatar')).status_code,
                    302,
                )


class EmailUsernameAuthAndUniquenessTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = auth_service.create_user_account(
            username='email_login_user',
            password='SecretPassword123!',
            email='LoginUser@Example.com',
            first_name='Somsack',
            last_name='Vong',
            role='user',
        )

    def test_email_normalized_and_authenticate_supports_username_and_email(self):
        self.assertEqual(self.user.email, 'loginuser@example.com')

        by_username = authenticate(username='email_login_user', password='SecretPassword123!')
        by_email_upper = authenticate(username='  LOGINUSER@EXAMPLE.COM  ', password='SecretPassword123!')
        by_email_kwarg = authenticate(email='loginuser@example.com', password='SecretPassword123!')

        self.assertEqual(by_username, self.user)
        self.assertEqual(by_email_upper, self.user)
        self.assertEqual(by_email_kwarg, self.user)

    def test_blank_identifier_returns_none_even_when_empty_email_users_exist(self):
        User.objects.create_user(username='no_email_1', password='SecretPassword123!', email='')
        User.objects.create_user(username='no_email_2', password='SecretPassword123!', email='')

        self.assertIsNone(authenticate(username='', password='SecretPassword123!'))
        self.assertIsNone(authenticate(username='   ', password='SecretPassword123!'))
        self.assertIsNone(authenticate(email='', password='SecretPassword123!'))

    def test_legacy_duplicate_emails_return_none_safely_and_allow_last_login_update(self):
        dup1 = User(username='legacy_dup_1', email='dup@example.com')
        dup1.set_password('SecretPassword123!')
        dup2 = User(username='legacy_dup_2', email='dup@example.com')
        dup2.set_password('SecretPassword123!')
        User.objects.bulk_create([dup1, dup2])

        self.assertIsNone(authenticate(username='dup@example.com', password='SecretPassword123!'))
        self.assertIsNone(selectors.get_user_by_email('dup@example.com'))

        # update_last_login uses update_fields=['last_login'], which must skip email uniqueness check.
        saved_dup1 = User.objects.get(username='legacy_dup_1')
        update_last_login(User, saved_dup1)

    def test_email_uniqueness_enforced_by_signal_service_and_web_views(self):
        with self.assertRaises(ValidationError):
            User.objects.create_user(
                username='dup_signal_user',
                password='SecretPassword123!',
                email='LOGINUSER@example.com',
            )

        with self.assertRaises(ValidationError):
            auth_service.create_user_account(
                username='dup_service_user',
                password='SecretPassword123!',
                email='loginuser@example.com',
            )

        other = auth_service.create_user_account(
            username='other_unique_user',
            password='SecretPassword123!',
            email='other@example.com',
        )
        with self.assertRaises(ValidationError):
            auth_service.update_user_profile(other, 'Other', 'User', 'LOGINUSER@example.com')

        # Updating same user with their own email succeeds
        auth_service.update_user_profile(other, 'Other', 'Updated', 'OTHER@example.com')
        other.refresh_from_db()
        self.assertEqual(other.email, 'other@example.com')

        # Web views reject duplicate email cleanly without unhandled ValidationError
        admin = auth_service.create_user_account(
            username='web_admin_email_check',
            password='SecretPassword123!',
            role='admin',
        )
        admin_client = Client()
        admin_client.force_login(admin)
        create_resp = admin_client.post(
            reverse('user_create'),
            {
                'username': 'new_user_dup_email',
                'email': 'loginuser@example.com',
                'password': 'SecretPassword123!',
                'role': 'user',
            },
        )
        self.assertEqual(create_resp.status_code, 200)
        self.assertContains(create_resp, 'ອີເມວນີ້ມີຢູ່ໃນລະບົບແລ້ວ')

    def test_lockout_parity_across_username_and_email(self):
        for _ in range(auth_service.MAX_LOGIN_ATTEMPTS):
            is_locked, _ = auth_service.record_failed_login('LOGINUSER@example.com')
        self.assertTrue(is_locked)
        self.assertTrue(auth_service.is_account_locked('email_login_user'))
        self.assertTrue(auth_service.is_account_locked('loginuser@example.com'))

        auth_service.clear_login_lockout('email_login_user')
        self.assertFalse(auth_service.is_account_locked('loginuser@example.com'))

        auth_service.lock_account('email_login_user')
        self.assertTrue(auth_service.is_account_locked('LOGINUSER@example.com'))

    @override_settings(
        EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
        SITE_URL='https://dms.example.com',
    )
    def test_password_change_and_reset_flow_with_mail_outbox(self):
        auth_service.change_user_password(self.user, 'NewStrongPass456!')
        self.assertTrue(self.user.check_password('NewStrongPass456!'))
        self.assertTrue(AuditLog.objects.filter(user=self.user, action='edit').exists())

        auth_service.lock_account(self.user.username)
        self.assertTrue(auth_service.is_account_locked(self.user.email))

        sent = auth_service.request_password_reset('LOGINUSER@example.com')
        self.assertTrue(sent)
        self.assertEqual(len(mail.outbox), 1)
        body = mail.outbox[0].body
        self.assertIn('https://dms.example.com/reset-password?uid=', body)

        uid_match = re.search(r'UID:\s*(\S+)', body)
        token_match = re.search(r'Token:\s*(\S+)', body)
        self.assertIsNotNone(uid_match)
        self.assertIsNotNone(token_match)

        uid = uid_match.group(1)
        token = token_match.group(1)

        auth_service.confirm_password_reset(uid, token, 'ResetStrongPass789!')
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('ResetStrongPass789!'))
        self.assertFalse(auth_service.is_account_locked(self.user.username))

        # Reusing consumed reset token fails
        with self.assertRaises(ValidationError):
            auth_service.confirm_password_reset(uid, token, 'AnotherStrongPass999!')

    @override_settings(
        EMAIL_BACKEND='django.core.mail.backends.smtp.EmailBackend',
        EMAIL_HOST_USER='',
    )
    def test_password_reset_smtp_noop_when_unconfigured_and_catches_errors(self):
        self.assertFalse(auth_service.request_password_reset('loginuser@example.com'))

        with override_settings(EMAIL_HOST_USER='sender@gmail.com'):
            with patch('accounts.services.auth_service.send_mail', side_effect=OSError('SMTP down')):
                with self.assertLogs('accounts.services.auth_service', level='ERROR'):
                    self.assertFalse(auth_service.request_password_reset('loginuser@example.com'))


class AuthV1SelfServiceViewsUnitTests(TestCase):
    def setUp(self):
        cache.clear()
        self.factory = APIRequestFactory()
        self.user = auth_service.create_user_account(
            username='v1_self_user',
            password='SecretPassword123!',
            email='v1self@example.com',
            first_name='Initial',
            last_name='User',
            role='user',
        )
        self.other = auth_service.create_user_account(
            username='v1_other_user',
            password='SecretPassword123!',
            email='v1other@example.com',
            role='user',
        )

    def test_email_login_and_single_use_2fa_temptoken(self):
        two_factor = auth_service.setup_user_two_factor(self.user)
        auth_service.enable_user_two_factor(two_factor)

        login_view = LoginAPIView.as_view()
        verify_view = Verify2FAAPIView.as_view()

        req1 = self.factory.post(
            '/api/v1/auth/login/',
            {'email': 'v1self@example.com', 'password': 'SecretPassword123!'},
            format='json',
        )
        resp1 = login_view(req1)
        self.assertEqual(resp1.status_code, 200)
        self.assertTrue(resp1.data['require2fa'])
        temp_token = resp1.data['tempToken']

        # Wrong TOTP code preserves jti for retry
        bad_req = self.factory.post(
            '/api/v1/auth/2fa/verify/',
            {'tempToken': temp_token, 'code': '000000'},
            format='json',
        )
        self.assertEqual(verify_view(bad_req).status_code, 400)

        # Valid TOTP succeeds once
        valid_code = pyotp.TOTP(two_factor.secret_key).now()
        ok_req = self.factory.post(
            '/api/v1/auth/2fa/verify/',
            {'tempToken': temp_token, 'code': valid_code},
            format='json',
        )
        ok_resp = verify_view(ok_req)
        self.assertEqual(ok_resp.status_code, 200)
        self.assertIn('accessToken', ok_resp.data['tokens'])

        # Replay of consumed tempToken fails with 401 temp_token_used
        replay_req = self.factory.post(
            '/api/v1/auth/2fa/verify/',
            {'tempToken': temp_token, 'code': valid_code},
            format='json',
        )
        replay_resp = verify_view(replay_req)
        self.assertEqual(replay_resp.status_code, 401)
        self.assertEqual(replay_resp.data['error']['code'], 'temp_token_used')

    def test_me_patch_avatar_password_and_2fa_self_service(self):
        me_view = MeAPIView.as_view()
        avatar_view = MeAvatarAPIView.as_view()
        change_pw_view = ChangePasswordAPIView.as_view()
        setup_2fa_view = Setup2FAAPIView.as_view()
        disable_2fa_view = Disable2FAAPIView.as_view()

        # PATCH /me/ rejects duplicate email with 400
        dup_req = self.factory.patch('/api/v1/auth/me/', {'email': 'v1other@example.com'}, format='json')
        force_authenticate(dup_req, user=self.user)
        self.assertEqual(me_view(dup_req).status_code, 400)

        # PATCH /me/ updates profile and ignores role escalation
        patch_req = self.factory.patch(
            '/api/v1/auth/me/',
            {'firstName': 'Updated', 'lastName': 'Name', 'email': 'UPDATED@example.com', 'role': 'admin'},
            format='json',
        )
        force_authenticate(patch_req, user=self.user)
        patch_resp = me_view(patch_req)
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.data['firstName'], 'Updated')
        self.assertEqual(patch_resp.data['email'], 'updated@example.com')
        self.assertEqual(patch_resp.data['role'], 'user')

        # Avatar upload rejects non-image and accepts PNG
        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                bad_avatar = SimpleUploadedFile('fake.png', b'not-an-image', content_type='image/png')
                bad_req = self.factory.post('/api/v1/auth/me/avatar/', {'avatar': bad_avatar}, format='multipart')
                force_authenticate(bad_req, user=self.user)
                self.assertEqual(avatar_view(bad_req).status_code, 400)

                buf = BytesIO()
                Image.new('RGB', (12, 12), color='red').save(buf, format='PNG')
                good_avatar = SimpleUploadedFile('avatar.png', buf.getvalue(), content_type='image/png')
                good_req = self.factory.post('/api/v1/auth/me/avatar/', {'avatar': good_avatar}, format='multipart')
                force_authenticate(good_req, user=self.user)
                good_resp = avatar_view(good_req)
                self.assertEqual(good_resp.status_code, 200)
                self.assertIsNotNone(good_resp.data['avatarUrl'])

                get_avatar_req = self.factory.get('/api/v1/auth/me/avatar/')
                force_authenticate(get_avatar_req, user=self.user)
                get_avatar_resp = avatar_view(get_avatar_req)
                try:
                    self.assertEqual(get_avatar_resp.status_code, 200)
                    self.assertEqual(get_avatar_resp['Cache-Control'], 'private, no-store')
                finally:
                    # Close only the file handle; response.close() emits request_finished,
                    # which triggers close_old_connections() inside TestCase's atomic block.
                    if getattr(get_avatar_resp, 'file_to_stream', None) is not None:
                        get_avatar_resp.file_to_stream.close()

        # Change password checks confirmPassword mismatch when provided
        mismatch_req = self.factory.post(
            '/api/v1/auth/change-password/',
            {'currentPassword': 'SecretPassword123!', 'newPassword': 'NewPassword456!', 'confirmPassword': 'Other'},
            format='json',
        )
        force_authenticate(mismatch_req, user=self.user)
        self.assertEqual(change_pw_view(mismatch_req).status_code, 400)

        ok_pw_req = self.factory.post(
            '/api/v1/auth/change-password/',
            {'currentPassword': 'SecretPassword123!', 'newPassword': 'NewPassword456!'},
            format='json',
        )
        force_authenticate(ok_pw_req, user=self.user)
        self.assertEqual(change_pw_view(ok_pw_req).status_code, 200)

        # Setup & disable 2FA
        setup_get_req = self.factory.get('/api/v1/auth/2fa/setup/')
        force_authenticate(setup_get_req, user=self.user)
        setup_get_resp = setup_2fa_view(setup_get_req)
        self.assertEqual(setup_get_resp.status_code, 200)
        self.assertFalse(setup_get_resp.data['isEnabled'])
        secret = setup_get_resp.data['secretKey']

        code = pyotp.TOTP(secret).now()
        setup_post_req = self.factory.post('/api/v1/auth/2fa/setup/', {'code': code}, format='json')
        force_authenticate(setup_post_req, user=self.user)
        self.assertEqual(setup_2fa_view(setup_post_req).status_code, 200)
        self.assertTrue(auth_service.user_has_2fa_enabled(self.user))

        disable_req = self.factory.post(
            '/api/v1/auth/2fa/disable/',
            {'password': 'NewPassword456!', 'code': pyotp.TOTP(secret).now()},
            format='json',
        )
        force_authenticate(disable_req, user=self.user)
        self.assertEqual(disable_2fa_view(disable_req).status_code, 200)
        self.assertFalse(auth_service.user_has_2fa_enabled(self.user))

    @override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
    def test_password_reset_api_views_and_confirm_password_validation(self):
        reset_req_view = PasswordResetRequestAPIView.as_view()
        reset_confirm_view = PasswordResetConfirmAPIView.as_view()

        req = self.factory.post('/api/v1/auth/password-reset/', {'email': 'v1self@example.com'}, format='json')
        resp = reset_req_view(req)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)

        body = mail.outbox[0].body
        uid = re.search(r'UID:\s*(\S+)', body).group(1)
        token = re.search(r'Token:\s*(\S+)', body).group(1)

        # Mismatched optional confirmPassword returns 400
        bad_confirm = self.factory.post(
            '/api/v1/auth/password-reset/confirm/',
            {'uid': uid, 'token': token, 'newPassword': 'ResetApiPass789!', 'confirmPassword': 'Wrong'},
            format='json',
        )
        self.assertEqual(reset_confirm_view(bad_confirm).status_code, 400)

        # Valid confirm without confirmPassword succeeds
        ok_confirm = self.factory.post(
            '/api/v1/auth/password-reset/confirm/',
            {'uid': uid, 'token': token, 'newPassword': 'ResetApiPass789!'},
            format='json',
        )
        self.assertEqual(reset_confirm_view(ok_confirm).status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('ResetApiPass789!'))


class WebUserManagementAndSeedDemoTests(TestCase):
    """Verify Web Admin user create/edit workflows (with Department/CEO) and seed_demo command."""

    def setUp(self):
        self.admin = auth_service.create_user_account(
            username='web_user_admin',
            password='AdminPassword123!',
            email='webadmin@example.com',
            role='admin',
        )
        self.dept_it = Department.objects.create(name='Information Technology', code='IT')
        self.dept_fin = Department.objects.create(name='Finance', code='FIN')
        self.client = Client()
        self.client.force_login(self.admin)

    def test_user_create_and_edit_support_department_ceo_and_2fa_reset(self):
        # Create a CEO user assigned to Finance via /users/create/
        create_resp = self.client.post(
            reverse('user_create'),
            {
                'username': 'ceo_web_user',
                'first_name': 'Somsack',
                'last_name': 'CEO',
                'email': 'CEO.Web@Example.com',
                'password': 'StrongCeoPassword123!',
                'role': 'ceo',
                'department_id': str(self.dept_fin.pk),
            },
            follow=True,
        )
        self.assertEqual(create_resp.status_code, 200)
        ceo_user = User.objects.get(username='ceo_web_user')
        self.assertEqual(ceo_user.email, 'ceo.web@example.com')
        self.assertTrue(ceo_user.groups.filter(name='CEO').exists())
        self.assertEqual(ceo_user.profile.department, self.dept_fin)
        self.assertContains(create_resp, 'Finance (FIN)')

        # Enable 2FA then verify admin can edit role/department/password/2FA reset via /users/<pk>/edit/
        tf = auth_service.setup_user_two_factor(ceo_user)
        auth_service.enable_user_two_factor(tf)
        self.assertTrue(auth_service.user_has_2fa_enabled(ceo_user))

        edit_resp = self.client.post(
            reverse('user_edit', args=[ceo_user.pk]),
            {
                'first_name': 'Somsack',
                'last_name': 'Manager',
                'email': 'mgr.web@example.com',
                'role': 'manager',
                'department_id': str(self.dept_it.pk),
                'is_active': 'on',
                'new_password': 'UpdatedManagerPass123!',
                'reset_2fa': 'on',
            },
            follow=True,
        )
        self.assertEqual(edit_resp.status_code, 200)
        ceo_user.refresh_from_db()
        self.assertEqual(ceo_user.email, 'mgr.web@example.com')
        self.assertFalse(ceo_user.groups.filter(name='CEO').exists())
        self.assertTrue(ceo_user.groups.filter(name='Manager').exists())
        self.assertEqual(ceo_user.profile.department, self.dept_it)
        self.assertTrue(ceo_user.check_password('UpdatedManagerPass123!'))
        self.assertFalse(auth_service.user_has_2fa_enabled(ceo_user))

        # Weak password rejected cleanly on /users/create/
        weak_resp = self.client.post(
            reverse('user_create'),
            {
                'username': 'weak_pw_user',
                'email': 'weak@example.com',
                'password': '123',
                'role': 'user',
                'department_id': str(self.dept_it.pk),
            },
        )
        self.assertEqual(weak_resp.status_code, 200)
        self.assertFalse(User.objects.filter(username='weak_pw_user').exists())

        # Superuser accounts remain protected from /users/<pk>/edit/
        su = User.objects.create_user(username='protected_su', password='SuperPassword123!', is_superuser=True)
        su_resp = self.client.get(reverse('user_edit', args=[su.pk]))
        self.assertEqual(su_resp.status_code, 302)

    def test_seed_demo_requires_debug_or_force_and_is_idempotent(self):
        from documents.models import Document, DocumentTemplate
        from signatures.models import OrganizationStamp, PersonalSignature, SignatureRequest

        with override_settings(DEBUG=False):
            with self.assertRaises(CommandError):
                call_command('seed_demo')

        with TemporaryDirectory() as media_root:
            with override_settings(
                DEBUG=True,
                MEDIA_ROOT=media_root,
                FILE_ENCRYPTION_KEY=Fernet.generate_key().decode(),
            ):
                call_command('seed_demo')
                first_counts = (
                    Department.objects.count(),
                    User.objects.count(),
                    DocumentTemplate.objects.count(),
                    Document.objects.count(),
                    PersonalSignature.objects.count(),
                    OrganizationStamp.objects.count(),
                    SignatureRequest.objects.count(),
                )
                self.assertTrue(User.objects.filter(username='demo_ceo', groups__name='CEO').exists())
                self.assertGreaterEqual(DocumentTemplate.objects.count(), 3)
                self.assertGreaterEqual(Document.objects.count(), 4)
                self.assertGreaterEqual(OrganizationStamp.objects.count(), 2)
                self.assertGreaterEqual(SignatureRequest.objects.count(), 2)

                # Second execution remains idempotent without duplicating records
                call_command('seed_demo')
                second_counts = (
                    Department.objects.count(),
                    User.objects.count(),
                    DocumentTemplate.objects.count(),
                    Document.objects.count(),
                    PersonalSignature.objects.count(),
                    OrganizationStamp.objects.count(),
                    SignatureRequest.objects.count(),
                )
                self.assertEqual(first_counts, second_counts)
