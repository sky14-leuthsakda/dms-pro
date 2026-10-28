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
