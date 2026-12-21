from typing import Optional

from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.urls import NoReverseMatch, reverse
from rest_framework import serializers

from accounts import selectors as account_selectors
from accounts.services import auth_service
from documents.validators import validate_image_file


def _resolve_user_role(user):
    """Map Django flags and groups to the canonical DMS Pro role string."""
    if user.is_superuser or user.is_staff:
        return 'admin'
    group_names = set(user.groups.values_list('name', flat=True))
    for role_key, group_name in (('ceo', 'CEO'), ('manager', 'Manager'), ('editor', 'Editor')):
        if group_name in group_names:
            return role_key
    return 'user'


class UserProfileSerializer(serializers.ModelSerializer):
    """Serialize authenticated user profile matching the Mobile User contract."""

    firstName = serializers.CharField(source='first_name', read_only=True)
    lastName = serializers.CharField(source='last_name', read_only=True)
    fullName = serializers.SerializerMethodField()
    department = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    is2faEnabled = serializers.SerializerMethodField()
    avatarUrl = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'firstName',
            'lastName',
            'fullName',
            'department',
            'role',
            'is2faEnabled',
            'avatarUrl',
        ]

    def get_fullName(self, obj) -> str:
        return obj.get_full_name().strip() or obj.username

    def get_department(self, obj) -> Optional[str]:
        profile = getattr(obj, 'profile', None)
        if profile and profile.department:
            return profile.department.name
        return None

    def get_role(self, obj) -> str:
        return _resolve_user_role(obj)

    def get_is2faEnabled(self, obj) -> bool:
        return auth_service.user_has_2fa_enabled(obj)

    def get_avatarUrl(self, obj) -> Optional[str]:
        profile = getattr(obj, 'profile', None)
        if not profile or not profile.avatar:
            return None
        try:
            avatar_path = reverse('api_v1_auth_me_avatar')
        except NoReverseMatch:
            avatar_path = '/api/v1/auth/me/avatar/'
        request = self.context.get('request')
        if request is not None:
            return request.build_absolute_uri(avatar_path)
        return avatar_path


class LoginSerializer(serializers.Serializer):
    """Validate username or email and password credentials for API login."""

    username = serializers.CharField(required=False, allow_blank=True, trim_whitespace=True, default='')
    email = serializers.CharField(required=False, allow_blank=True, trim_whitespace=True, default='')
    password = serializers.CharField(required=True, allow_blank=False, write_only=True)

    def validate(self, attrs):
        username = (attrs.get('username') or '').strip()
        email = (attrs.get('email') or '').strip()
        identifier = username or email
        if not identifier:
            raise serializers.ValidationError({'username': 'Username or email is required.'})
        attrs['username'] = identifier
        return attrs


class Verify2FASerializer(serializers.Serializer):
    """Validate temporary 2FA handoff token and 6-digit TOTP code."""

    tempToken = serializers.CharField(required=True, allow_blank=False)
    code = serializers.CharField(required=True, min_length=6, max_length=6, trim_whitespace=True)


class RefreshTokenSerializer(serializers.Serializer):
    """Validate refresh token payload for token rotation."""

    refreshToken = serializers.CharField(required=True, allow_blank=False)


class LogoutSerializer(serializers.Serializer):
    """Validate optional refresh token to blacklist on logout."""

    refreshToken = serializers.CharField(required=False, allow_blank=True, default='')


class UpdateProfileSerializer(serializers.Serializer):
    """Validate self-service profile updates (firstName, lastName, unique email)."""

    firstName = serializers.CharField(required=False, allow_blank=True, max_length=150, trim_whitespace=True)
    lastName = serializers.CharField(required=False, allow_blank=True, max_length=150, trim_whitespace=True)
    email = serializers.EmailField(required=False, allow_blank=True, max_length=254)

    def validate_email(self, value):
        cleaned = (value or '').strip().lower()
        user = self.context.get('user')
        exclude_id = user.pk if user is not None else None
        if cleaned and account_selectors.check_email_exists(cleaned, exclude_user_id=exclude_id):
            raise serializers.ValidationError('ອີເມວນີ້ມີຢູ່ໃນລະບົບແລ້ວ')
        return cleaned


class AvatarUploadSerializer(serializers.Serializer):
    """Validate multipart avatar image uploads using magic-byte and Pillow verification."""

    avatar = serializers.FileField(required=True)

    def validate_avatar(self, value):
        try:
            validate_image_file(value, max_size=5 * 1024 * 1024)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        return value


class ChangePasswordSerializer(serializers.Serializer):
    """Validate authenticated password change requests."""

    currentPassword = serializers.CharField(required=True, allow_blank=False, write_only=True)
    newPassword = serializers.CharField(required=True, allow_blank=False, write_only=True)
    confirmPassword = serializers.CharField(required=False, allow_blank=True, allow_null=True, default=None, write_only=True)

    def validate(self, attrs):
        user = self.context['user']
        if not user.check_password(attrs['currentPassword']):
            raise serializers.ValidationError({'currentPassword': 'ລະຫັດຜ່ານປັດຈຸບັນບໍ່ຖືກຕ້ອງ'})

        confirm = attrs.get('confirmPassword')
        if confirm is not None and confirm != attrs['newPassword']:
            raise serializers.ValidationError({'confirmPassword': 'ລະຫັດຜ່ານໃໝ່ ແລະ ຢືນຢັນລະຫັດຜ່ານບໍ່ກົງກັນ'})

        try:
            validate_password(attrs['newPassword'], user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'newPassword': list(exc.messages)})

        return attrs


class PasswordResetRequestSerializer(serializers.Serializer):
    """Validate password reset email request payload."""

    email = serializers.EmailField(required=True, allow_blank=False)


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Validate password reset token confirmation payload."""

    uid = serializers.CharField(required=True, allow_blank=False, trim_whitespace=True)
    token = serializers.CharField(required=True, allow_blank=False, trim_whitespace=True)
    newPassword = serializers.CharField(required=True, allow_blank=False, write_only=True)
    confirmPassword = serializers.CharField(required=False, allow_blank=True, allow_null=True, default=None, write_only=True)

    def validate(self, attrs):
        confirm = attrs.get('confirmPassword')
        if confirm is not None and confirm != attrs['newPassword']:
            raise serializers.ValidationError({'confirmPassword': 'ລະຫັດຜ່ານໃໝ່ ແລະ ຢືນຢັນລະຫັດຜ່ານບໍ່ກົງກັນ'})
        return attrs


class Setup2FAConfirmSerializer(serializers.Serializer):
    """Validate 6-digit TOTP confirmation code when enabling 2FA."""

    code = serializers.CharField(required=True, min_length=6, max_length=6, trim_whitespace=True)


class Disable2FASerializer(serializers.Serializer):
    """Validate password (and optional TOTP code) when disabling 2FA."""

    password = serializers.CharField(required=True, allow_blank=False, write_only=True)
    code = serializers.CharField(required=False, allow_blank=True, allow_null=True, default=None, trim_whitespace=True)
