"""
Accounts Views Package
Re-exports all modular views for clean routing and backward compatibility.
"""
from .auth_views import (
    user_login,
    user_logout,
    user_list,
    user_create,
    user_edit,
    user_delete,
    profile,
    profile_avatar,
    setup_2fa,
    disable_2fa,
    verify_2fa,
)

__all__ = [
    'user_login',
    'user_logout',
    'user_list',
    'user_create',
    'user_edit',
    'user_delete',
    'profile',
    'profile_avatar',
    'setup_2fa',
    'disable_2fa',
    'verify_2fa',
]
