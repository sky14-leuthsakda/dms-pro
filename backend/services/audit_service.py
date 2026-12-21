import ipaddress

from django.conf import settings

from documents.models import AuditLog


def _validate_ip(raw_ip):
    """Return a canonical IP string if valid, otherwise None."""
    if not raw_ip:
        return None
    try:
        return str(ipaddress.ip_address(str(raw_ip).strip()))
    except ValueError:
        return None


def _is_trusted_proxy(remote_ip, trusted_proxies):
    """Return True when the direct peer IP matches a configured trusted proxy."""
    if not remote_ip or not trusted_proxies:
        return False
    peer_addr = ipaddress.ip_address(remote_ip)
    for entry in trusted_proxies:
        candidate = (entry or '').strip()
        if not candidate:
            continue
        try:
            if '/' in candidate:
                if peer_addr in ipaddress.ip_network(candidate, strict=False):
                    return True
            elif peer_addr == ipaddress.ip_address(candidate):
                return True
        except ValueError:
            continue
    return False


def get_client_ip(request):
    """Extract and validate the client IP, honoring X-Forwarded-For only from trusted proxies."""
    if not request:
        return None

    meta = getattr(request, 'META', {}) or {}
    remote_ip = _validate_ip(meta.get('REMOTE_ADDR'))
    trusted_proxies = getattr(settings, 'TRUSTED_PROXY_IPS', []) or []

    if remote_ip and _is_trusted_proxy(remote_ip, trusted_proxies):
        forwarded_for = meta.get('HTTP_X_FORWARDED_FOR', '')
        if forwarded_for:
            leftmost_ip = _validate_ip(forwarded_for.split(',')[0])
            if leftmost_ip:
                return leftmost_ip

    return remote_ip


def log_enterprise_action(user, action, document=None, request=None, description=''):
    """Record a unified audit trail entry across all backend applications."""
    ip = get_client_ip(request)

    return AuditLog.objects.create(
        user=user if user and user.is_authenticated else None,
        action=action,
        document=document,
        description=description,
        ip_address=ip
    )
