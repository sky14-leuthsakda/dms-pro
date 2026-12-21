from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.db.models.signals import pre_save
from django.dispatch import receiver


@receiver(pre_save, sender=User)
def enforce_unique_user_email(sender, instance, update_fields=None, **kwargs):
    """Normalize non-empty user emails and enforce case-insensitive uniqueness."""
    if update_fields is not None and 'email' not in update_fields:
        return

    email = (instance.email or '').strip().lower()
    instance.email = email
    if not email:
        return

    duplicate_exists = User.objects.filter(email__iexact=email).exclude(pk=instance.pk).exists()
    if duplicate_exists:
        raise ValidationError({'email': 'ອີເມວນີ້ມີຢູ່ໃນລະບົບແລ້ວ'})
