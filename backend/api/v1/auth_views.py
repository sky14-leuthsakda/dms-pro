from django.core import signing
from django.core.cache import cache
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from accounts import selectors as account_selectors
from accounts.services import auth_service
from .serializers.auth_serializers import (
    LoginSerializer,
    LogoutSerializer,
    RefreshTokenSerializer,
    UserProfileSerializer,
    Verify2FASerializer,
)

TWO_FACTOR_TOKEN_SALT = 'api-2fa-login'
TWO_FACTOR_TOKEN_MAX_AGE = 300  # 5 minutes


def _error_response(code, message, http_status, details=None):
    """Build a standard API error envelope response."""
    return Response(
        {
            'error': {
                'code': code,
                'message': message,
                'details': details or {},
            }
        },
        status=http_status,
    )


def _issue_jwt_pair(user):
    """Mint access and refresh JWT strings for an authenticated user."""
    refresh = RefreshToken.for_user(user)
    return {
        'accessToken': str(refresh.access_token),
        'refreshToken': str(refresh),
    }


def _record_failed_2fa_attempt(user):
    """Track failed API 2FA attempts and lock account after threshold is reached."""
    attempts_key = f'api_2fa_attempts_{user.pk}'
    attempts = cache.get(attempts_key, 0) + 1
    cache.set(attempts_key, attempts, TWO_FACTOR_TOKEN_MAX_AGE)
    if attempts >= auth_service.MAX_LOGIN_ATTEMPTS:
        cache.set(f'login_lockout_{user.username}', True, auth_service.LOCKOUT_DURATION)
        cache.delete(attempts_key)
        return True, 0
    return False, auth_service.MAX_LOGIN_ATTEMPTS - attempts


class LoginAPIView(APIView):
    """Authenticate credentials and issue JWT tokens or a short-lived 2FA handoff token."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        username = serializer.validated_data['username']
        password = serializer.validated_data['password']

        if auth_service.is_account_locked(username):
            return _error_response(
                'account_locked',
                'ບັນຊີນີ້ຖືກລັອກຊົ່ວຄາວ ເນື່ອງຈາກ login ຜິດຫຼາຍເກີນໄປ — ກະລຸນາລອງໃໝ່ພາຍຫຼັງ 15 ນາທີ',
                status.HTTP_429_TOO_MANY_REQUESTS,
            )

        user = auth_service.authenticate_user(request, username=username, password=password)
        if user is None:
            is_locked, remaining = auth_service.record_failed_attempt(username)
            if is_locked:
                return _error_response(
                    'account_locked',
                    f'ທ່ານ login ຜິດຄົບ {auth_service.MAX_LOGIN_ATTEMPTS} ຄັ້ງແລ້ວ — ບັນຊີຖືກລັອກ 15 ນາທີ',
                    status.HTTP_429_TOO_MANY_REQUESTS,
                )
            return _error_response(
                'invalid_credentials',
                'ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ',
                status.HTTP_401_UNAUTHORIZED,
                details={'attemptsRemaining': remaining},
            )

        auth_service.reset_login_attempts(username)

        if auth_service.user_has_2fa_enabled(user):
            temp_token = signing.dumps({'user_id': user.pk}, salt=TWO_FACTOR_TOKEN_SALT)
            return Response(
                {
                    'require2fa': True,
                    'tempToken': temp_token,
                    'user': None,
                    'tokens': None,
                },
                status=status.HTTP_200_OK,
            )

        auth_service.log_account_action(user, 'login', request, f'{user.username} ເຂົ້າສູ່ລະບົບ (API)')
        return Response(
            {
                'require2fa': False,
                'user': UserProfileSerializer(user).data,
                'tokens': _issue_jwt_pair(user),
            },
            status=status.HTTP_200_OK,
        )


class Verify2FAAPIView(APIView):
    """Verify a signed tempToken and 6-digit TOTP code before issuing JWT tokens."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = Verify2FASerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        temp_token = serializer.validated_data['tempToken']
        code = serializer.validated_data['code']

        try:
            payload = signing.loads(
                temp_token,
                salt=TWO_FACTOR_TOKEN_SALT,
                max_age=TWO_FACTOR_TOKEN_MAX_AGE,
            )
        except signing.SignatureExpired:
            return _error_response('temp_token_expired', '2FA verification session has expired.', status.HTTP_401_UNAUTHORIZED)
        except signing.BadSignature:
            return _error_response('invalid_temp_token', 'Invalid 2FA verification token.', status.HTTP_401_UNAUTHORIZED)

        user = account_selectors.get_user_by_id(payload.get('user_id'))
        if not user or not user.is_active:
            return _error_response('invalid_user', 'Account is unavailable.', status.HTTP_401_UNAUTHORIZED)

        if auth_service.is_account_locked(user.username):
            return _error_response(
                'account_locked',
                'ບັນຊີນີ້ຖືກລັອກຊົ່ວຄາວ ເນື່ອງຈາກຢືນຢັນຜິດຫຼາຍເກີນໄປ',
                status.HTTP_429_TOO_MANY_REQUESTS,
            )

        two_factor = account_selectors.get_user_two_factor(user)
        if not two_factor or not two_factor.is_enabled:
            return _error_response('2fa_not_enabled', '2FA is not active on this account.', status.HTTP_400_BAD_REQUEST)

        if not auth_service.verify_two_factor_code(two_factor, code):
            is_locked, remaining = _record_failed_2fa_attempt(user)
            if is_locked:
                return _error_response(
                    'account_locked',
                    'ຢືນຢັນ 2FA ຜິດຫຼາຍເກີນໄປ — ບັນຊີຖືກລັອກ 15 ນາທີ',
                    status.HTTP_429_TOO_MANY_REQUESTS,
                )
            return _error_response(
                'invalid_2fa_code',
                'ລະຫັດ 2FA ບໍ່ຖືກຕ້ອງ',
                status.HTTP_400_BAD_REQUEST,
                details={'attemptsRemaining': remaining},
            )

        cache.delete(f'api_2fa_attempts_{user.pk}')
        auth_service.reset_login_attempts(user.username)
        auth_service.log_account_action(user, 'login', request, f'{user.username} ເຂົ້າສູ່ລະບົບ (2FA API)')
        return Response(
            {
                'require2fa': False,
                'user': UserProfileSerializer(user).data,
                'tokens': _issue_jwt_pair(user),
            },
            status=status.HTTP_200_OK,
        )


class RefreshTokenAPIView(APIView):
    """Rotate a valid refresh token and return a fresh access/refresh token pair."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = RefreshTokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        refresh_token = serializer.validated_data['refreshToken']
        jwt_serializer = TokenRefreshSerializer(data={'refresh': refresh_token})
        try:
            jwt_serializer.is_valid(raise_exception=True)
        except TokenError:
            return _error_response('invalid_token', 'Refresh token is invalid or expired.', status.HTTP_401_UNAUTHORIZED)

        validated = jwt_serializer.validated_data
        return Response(
            {
                'accessToken': validated['access'],
                'refreshToken': validated.get('refresh', refresh_token),
            },
            status=status.HTTP_200_OK,
        )


class LogoutAPIView(APIView):
    """Blacklist the submitted refresh token and record the logout audit event."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        refresh_token = serializer.validated_data.get('refreshToken', '').strip()
        if refresh_token:
            try:
                RefreshToken(refresh_token).blacklist()
            except TokenError:
                pass

        auth_service.log_account_action(request.user, 'logout', request, f'{request.user.username} ອອກຈາກລະບົບ (API)')
        return Response({'success': True}, status=status.HTTP_200_OK)


class MeAPIView(APIView):
    """Return the authenticated user's profile, role, department, and 2FA status."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserProfileSerializer(request.user).data, status=status.HTTP_200_OK)
