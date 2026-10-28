"""
Signatures Views Package
Re-exports modular signature views for clean routing and backward compatibility.
"""
from .signature_views import (
    signature_dashboard,
    sign_document,
    save_profile_signature,
    verify_certificate,
    download_stamped_pdf,
    request_signature_create,
    decline_signature_request,
)

__all__ = [
    'signature_dashboard',
    'sign_document',
    'save_profile_signature',
    'verify_certificate',
    'download_stamped_pdf',
    'request_signature_create',
    'decline_signature_request',
]
