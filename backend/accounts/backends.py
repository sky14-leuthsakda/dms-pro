from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend


class EmailOrUsernameModelBackend(ModelBackend):
    """Authenticate users by matching username first, then case-insensitive email."""

    def authenticate(self, request, username=None, password=None, **kwargs):
        UserModel = get_user_model()
        identifier = (username or kwargs.get('email') or '').strip()
        if not identifier or password is None:
            return None

        try:
            user = UserModel.objects.get(**{UserModel.USERNAME_FIELD: identifier})
        except UserModel.DoesNotExist:
            try:
                user = UserModel.objects.get(email__iexact=identifier)
            except (UserModel.DoesNotExist, UserModel.MultipleObjectsReturned):
                return None

        if user.check_password(password) and self.user_can_authenticate(user):
            return user
        return None
