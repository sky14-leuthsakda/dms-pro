from django.contrib.auth.models import User
from rest_framework import serializers

from accounts.services import auth_service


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
        ]

    def get_fullName(self, obj):
        return obj.get_full_name().strip() or obj.username

    def get_department(self, obj):
        profile = getattr(obj, 'profile', None)
        if profile and profile.department:
            return profile.department.name
        return None

    def get_role(self, obj):
        return _resolve_user_role(obj)

    def get_is2faEnabled(self, obj):
        return auth_service.user_has_2fa_enabled(obj)


class LoginSerializer(serializers.Serializer):
    """Validate username and password credentials for API login."""

    username = serializers.CharField(required=True, allow_blank=False, trim_whitespace=True)
    password = serializers.CharField(required=True, allow_blank=False, write_only=True)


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
