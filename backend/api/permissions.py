from rest_framework.permissions import BasePermission

from accounts.services import auth_service
from documents import policies


class IsAdminOrManager(BasePermission):
    """Allow access only to Admin, Superuser, Manager, or CEO accounts."""

    def has_permission(self, request, view):
        return auth_service.can_access_dashboard(request.user)


class CanViewDocument(BasePermission):
    """Enforce Space Scope and confidentiality checks on a Document object."""

    def has_object_permission(self, request, view, obj):
        return policies.can_view_document(request.user, obj)


class CanEditDocument(BasePermission):
    """Enforce edit/delete authorization on a Document object."""

    def has_object_permission(self, request, view, obj):
        return policies.can_edit_document(request.user, obj)
