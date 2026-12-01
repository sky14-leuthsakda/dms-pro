import uuid

from django.test import TestCase, Client
from django.contrib.auth.models import User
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
        self.assertContains(login_response, 'ເຂົ້າສູ່ລະບົບສຳເລັດ')
        self.assertContains(login_response, 'toast-success')

        logout_response = self.client.get('/logout/', follow=True)
        self.assertContains(logout_response, 'ອອກຈາກລະບົບສຳເລັດ')
        self.assertContains(logout_response, 'toast-success')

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
