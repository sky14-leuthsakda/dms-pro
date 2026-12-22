import mimetypes
import os
import uuid

from django.core import signing
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import FileResponse
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from accounts import selectors as account_selectors
from accounts.models import UserProfile
from accounts.services import auth_service
from documents.validators import sanitize_download_filename
from .serializers.auth_serializers import (
    AvatarUploadSerializer,
    ChangePasswordSerializer,
    Disable2FASerializer,
    LoginSerializer,
    LogoutSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RefreshTokenSerializer,
    Setup2FAConfirmSerializer,
    UpdateProfileSerializer,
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
        auth_service.lock_account(user.username)
        cache.delete(attempts_key)
        return True, 0
    return False, auth_service.MAX_LOGIN_ATTEMPTS - attempts


class LoginAPIView(APIView):
    """Authenticate credentials and issue JWT tokens or a short-lived single-use 2FA handoff token."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth'

    @extend_schema(tags=['Auth'], summary='Login with username or email', request=LoginSerializer, responses={200: OpenApiTypes.OBJECT})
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
            jti = uuid.uuid4().hex
            cache.set(f'api_2fa_jti_{jti}', user.pk, TWO_FACTOR_TOKEN_MAX_AGE)
            temp_token = signing.dumps({'user_id': user.pk, 'jti': jti}, salt=TWO_FACTOR_TOKEN_SALT)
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
                'user': UserProfileSerializer(user, context={'request': request}).data,
                'tokens': _issue_jwt_pair(user),
            },
            status=status.HTTP_200_OK,
        )


class Verify2FAAPIView(APIView):
    """Verify a single-use signed tempToken and 6-digit TOTP code before issuing JWT tokens."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth'

    @extend_schema(tags=['Auth'], summary='Verify TOTP 2FA code', request=Verify2FASerializer, responses={200: OpenApiTypes.OBJECT})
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

        jti = payload.get('jti')
        if not jti or cache.get(f'api_2fa_jti_{jti}') != user.pk:
            return _error_response(
                'temp_token_used',
                '2FA verification token has already been used or invalidated.',
                status.HTTP_401_UNAUTHORIZED,
            )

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

        cache.delete(f'api_2fa_jti_{jti}')
        cache.delete(f'api_2fa_attempts_{user.pk}')
        auth_service.reset_login_attempts(user.username)
        auth_service.log_account_action(user, 'login', request, f'{user.username} ເຂົ້າສູ່ລະບົບ (2FA API)')
        return Response(
            {
                'require2fa': False,
                'user': UserProfileSerializer(user, context={'request': request}).data,
                'tokens': _issue_jwt_pair(user),
            },
            status=status.HTTP_200_OK,
        )


class RefreshTokenAPIView(APIView):
    """Rotate a valid refresh token and return a fresh access/refresh token pair."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(tags=['Auth'], summary='Rotate refresh token', request=RefreshTokenSerializer, responses={200: OpenApiTypes.OBJECT})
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

    @extend_schema(tags=['Auth'], summary='Logout and blacklist refresh token', request=LogoutSerializer, responses={200: OpenApiTypes.OBJECT})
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
    """Retrieve or update the authenticated user's profile fields."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Auth'], summary='Get current user profile', responses={200: UserProfileSerializer})
    def get(self, request):
        return Response(UserProfileSerializer(request.user, context={'request': request}).data, status=status.HTTP_200_OK)

    @extend_schema(tags=['Auth'], summary='Update current user profile', request=UpdateProfileSerializer, responses={200: UserProfileSerializer})
    def patch(self, request):
        serializer = UpdateProfileSerializer(
            data=request.data,
            context={'user': request.user},
            partial=True,
        )
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        first_name = data.get('firstName', request.user.first_name)
        last_name = data.get('lastName', request.user.last_name)
        email = data.get('email', request.user.email)

        try:
            auth_service.update_user_profile(
                user=request.user,
                first_name=first_name,
                last_name=last_name,
                email=email,
            )
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, 'message_dict') else {'non_field_errors': exc.messages}
            raise DRFValidationError(detail)

        auth_service.log_account_action(request.user, 'edit', request, f'{request.user.username} ອັບເດດຂໍ້ມູນໂປຣໄຟລ໌ (API)')
        return Response(UserProfileSerializer(request.user, context={'request': request}).data, status=status.HTTP_200_OK)


class MeAvatarAPIView(APIView):
    """Stream or upload the authenticated user's profile avatar image."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(tags=['Auth'], summary='Stream profile avatar image', responses={(200, 'image/png'): OpenApiTypes.BINARY})
    def get(self, request):
        user_profile = UserProfile.objects.filter(user=request.user).first()
        if not user_profile or not user_profile.avatar or not user_profile.avatar.storage.exists(user_profile.avatar.name):
            return _error_response('not_found', 'Profile avatar not found.', status.HTTP_404_NOT_FOUND)

        content_type = mimetypes.guess_type(user_profile.avatar.name)[0] or 'application/octet-stream'
        filename = sanitize_download_filename(os.path.basename(user_profile.avatar.name), default='avatar.png')
        response = FileResponse(user_profile.avatar.open('rb'), content_type=content_type)
        response['Content-Disposition'] = f'inline; filename="{filename}"'
        response['Cache-Control'] = 'private, no-store'
        return response

    @extend_schema(tags=['Auth'], summary='Upload profile avatar image', request=AvatarUploadSerializer, responses={200: UserProfileSerializer})
    def post(self, request):
        serializer = AvatarUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user_profile, _ = UserProfile.objects.get_or_create(user=request.user)
        previous_avatar = user_profile.avatar
        user_profile.avatar = serializer.validated_data['avatar']
        user_profile.save()

        if previous_avatar and previous_avatar.name and previous_avatar.name != user_profile.avatar.name:
            previous_avatar.delete(save=False)

        request.user.refresh_from_db()
        auth_service.log_account_action(request.user, 'edit', request, f'{request.user.username} ອັບເດດຮູບປະຈຳຕົວ (API)')
        return Response(UserProfileSerializer(request.user, context={'request': request}).data, status=status.HTTP_200_OK)


class ChangePasswordAPIView(APIView):
    """Allow an authenticated user to change their password."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Auth'], summary='Change password', request=ChangePasswordSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'user': request.user})
        serializer.is_valid(raise_exception=True)

        try:
            auth_service.change_user_password(
                request.user,
                serializer.validated_data['newPassword'],
                request=request,
            )
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, 'message_dict') else {'newPassword': exc.messages}
            raise DRFValidationError(detail)

        return Response(
            {'success': True, 'message': 'ປ່ຽນລະຫັດຜ່ານສຳເລັດແລ້ວ'},
            status=status.HTTP_200_OK,
        )


class PasswordResetRequestAPIView(APIView):
    """Initiate a password reset email without revealing whether the email exists."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'password_reset'

    @extend_schema(tags=['Auth'], summary='Request password reset email', request=PasswordResetRequestSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        auth_service.request_password_reset(serializer.validated_data['email'])
        return Response(
            {
                'success': True,
                'message': 'ຖ້າອີເມວນີ້ມີຢູ່ໃນລະບົບ ພວກເຮົາໄດ້ສົ່ງຂໍ້ມູນການຣີເຊັດລະຫັດຜ່ານແລ້ວ',
            },
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmAPIView(APIView):
    """Confirm a password reset token and set a new password."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'password_reset'

    @extend_schema(tags=['Auth'], summary='Confirm password reset token', request=PasswordResetConfirmSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            auth_service.confirm_password_reset(
                uid=serializer.validated_data['uid'],
                token=serializer.validated_data['token'],
                new_password=serializer.validated_data['newPassword'],
                request=request,
            )
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, 'message_dict') else {'non_field_errors': exc.messages}
            raise DRFValidationError(detail)

        return Response(
            {'success': True, 'message': 'ຣີເຊັດລະຫັດຜ່ານສຳເລັດແລ້ວ'},
            status=status.HTTP_200_OK,
        )


class Setup2FAAPIView(APIView):
    """Retrieve TOTP provisioning details or confirm and enable 2FA."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Auth'], summary='Get TOTP 2FA setup QR and secret', responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        two_factor = auth_service.setup_user_two_factor(request.user)
        if two_factor.is_enabled:
            return Response(
                {
                    'isEnabled': True,
                    'secretKey': None,
                    'otpauthUri': None,
                    'qrCodeBase64': None,
                },
                status=status.HTTP_200_OK,
            )

        otpauth_uri = two_factor.get_totp_uri()
        return Response(
            {
                'isEnabled': False,
                'secretKey': two_factor.secret_key,
                'otpauthUri': otpauth_uri,
                'qrCodeBase64': auth_service.generate_qr_base64(otpauth_uri),
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(tags=['Auth'], summary='Confirm and enable TOTP 2FA', request=Setup2FAConfirmSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = Setup2FAConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        two_factor = auth_service.setup_user_two_factor(request.user)
        if two_factor.is_enabled:
            return Response({'isEnabled': True, 'success': True}, status=status.HTTP_200_OK)

        if not auth_service.verify_two_factor_code(two_factor, serializer.validated_data['code']):
            return _error_response('invalid_2fa_code', 'ລະຫັດ 2FA ບໍ່ຖືກຕ້ອງ', status.HTTP_400_BAD_REQUEST)

        auth_service.enable_user_two_factor(two_factor)
        auth_service.log_account_action(request.user, 'edit', request, f'{request.user.username} ເປີດໃຊ້ງານ 2FA (API)')
        return Response({'isEnabled': True, 'success': True}, status=status.HTTP_200_OK)


class Disable2FAAPIView(APIView):
    """Disable TOTP two-factor authentication after verifying the user's password (and optional TOTP code)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Auth'], summary='Disable TOTP 2FA', request=Disable2FASerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = Disable2FASerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        two_factor = account_selectors.get_user_two_factor(request.user)
        if not two_factor or not two_factor.is_enabled:
            return _error_response('2fa_not_enabled', '2FA is not active on this account.', status.HTTP_400_BAD_REQUEST)

        if not request.user.check_password(serializer.validated_data['password']):
            return _error_response('invalid_password', 'ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ', status.HTTP_400_BAD_REQUEST)

        code = (serializer.validated_data.get('code') or '').strip()
        if code and not auth_service.verify_two_factor_code(two_factor, code):
            return _error_response('invalid_2fa_code', 'ລະຫັດ 2FA ບໍ່ຖືກຕ້ອງ', status.HTTP_400_BAD_REQUEST)

        auth_service.disable_user_two_factor(request.user)
        auth_service.log_account_action(request.user, 'edit', request, f'{request.user.username} ປິດການໃຊ້ງານ 2FA (API)')
        return Response({'isEnabled': False, 'success': True}, status=status.HTTP_200_OK)
