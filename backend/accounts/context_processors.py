from .services.auth_service import can_access_dashboard
from .models import UserProfile


def dashboard_access(request):
    """Inject dashboard RBAC flag and authenticated user profile into template context."""
    user = request.user
    user_profile = None
    if user.is_authenticated:
        user_profile = UserProfile.objects.filter(user_id=user.pk).first()

    return {
        'can_view_dashboard': can_access_dashboard(user),
        'user_profile': user_profile,
    }
