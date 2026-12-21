from django.db import models
from django.contrib.auth.models import User
import pyotp


class UserProfile(models.Model):
    """Stores extended user profile metadata such as the avatar image."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    avatar = models.ImageField(upload_to='profile_images/', blank=True)

    def __str__(self):
        return f"{self.user.username} profile"


class UserTwoFactor(models.Model):
    """Stores per-user TOTP two-factor authentication configuration."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='two_factor')
    secret_key = models.CharField(max_length=32)
    is_enabled = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        status = "Enabled" if self.is_enabled else "Disabled"
        return f"{self.user.username} - 2FA {status}"

    def get_totp_uri(self):
        """Build an otpauth:// provisioning URI compatible with authenticator apps."""
        totp = pyotp.TOTP(self.secret_key)
        return totp.provisioning_uri(
            name=self.user.username,
            issuer_name="DMS Pro"
        )

    def verify_code(self, code):
        """Verify a 6-digit TOTP code allowing a +/- 1 time-step clock drift."""
        totp = pyotp.TOTP(self.secret_key)
        return totp.verify(code, valid_window=1)
