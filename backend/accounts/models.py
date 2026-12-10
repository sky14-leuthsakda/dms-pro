from django.db import models
from django.contrib.auth.models import User
import pyotp


class UserProfile(models.Model):
    """ເກັບຮູບປະຈຳຕົວຂອງຜູ້ໃຊ້."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    avatar = models.ImageField(upload_to='profile_images/', blank=True)

    def __str__(self):
        return f"{self.user.username} profile"


class UserTwoFactor(models.Model):
    """ເກັບຂໍ້ມູນ 2FA ຂອງແຕ່ລະ user"""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='two_factor')
    secret_key = models.CharField(max_length=32)
    is_enabled = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        status = "ເປີດ" if self.is_enabled else "ປິດ"
        return f"{self.user.username} - 2FA {status}"

    def get_totp_uri(self):
        """ສ້າງ URI ສຳລັບ QR code ທີ່ Google Authenticator ອ່ານໄດ້"""
        totp = pyotp.TOTP(self.secret_key)
        return totp.provisioning_uri(
            name=self.user.username,
            issuer_name="DMS Pro"
        )

    def verify_code(self, code):
        """ກວດວ່າ code 6 ຫຼັກທີ່ user ພິມມາ ຖືກຕ້ອງບໍ"""
        totp = pyotp.TOTP(self.secret_key)
        
        return totp.verify(code, valid_window=1)