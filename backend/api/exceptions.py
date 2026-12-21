from rest_framework.views import exception_handler


def _extract_error_code(exc, data):
    """Extract a machine-readable error code from a DRF exception or payload."""
    if isinstance(data, dict) and 'detail' in data and hasattr(data['detail'], 'code'):
        return str(data['detail'].code)
    return str(getattr(exc, 'default_code', 'api_error'))


def _extract_error_message(data):
    """Extract a concise human-readable summary message from DRF error data."""
    if isinstance(data, dict):
        if 'detail' in data:
            return str(data['detail'])
        return 'Validation failed.'
    if isinstance(data, list) and data:
        return str(data[0])
    return str(data)


def api_exception_handler(exc, context):
    """Wrap DRF error responses in the standard {error: {code, message, details}} envelope."""
    response = exception_handler(exc, context)
    if response is None:
        return None

    raw_data = response.data
    details = raw_data if isinstance(raw_data, dict) and 'detail' not in raw_data else {}
    response.data = {
        'error': {
            'code': _extract_error_code(exc, raw_data),
            'message': _extract_error_message(raw_data),
            'details': details,
        }
    }
    return response
