from documents.models import AuditLog


def log_enterprise_action(user, action, document=None, request=None, description=''):
    """
    Unified Audit Logging Service ສຳລັບທຸກ App ພາຍໃນລະບົບ
    """
    ip = None
    if request:
        ip = request.META.get('HTTP_X_FORWARDED_FOR', request.META.get('REMOTE_ADDR'))
        if ip:
            ip = ip.split(',')[0].strip()

    return AuditLog.objects.create(
        user=user if user and user.is_authenticated else None,
        action=action,
        document=document,
        description=description,
        ip_address=ip
    )
