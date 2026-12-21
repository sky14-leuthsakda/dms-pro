from django.urls import path
from .v1.views import HealthCheckView

urlpatterns = [
    path('health/', HealthCheckView.as_view(), name='api_v1_health'),
]
