import uuid
from io import BytesIO
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.test import TestCase, Client
from django.test import TransactionTestCase, override_settings
from django.contrib.auth.models import User
from django.core.files.base import ContentFile
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from PIL import Image

from .models import UserProfile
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
