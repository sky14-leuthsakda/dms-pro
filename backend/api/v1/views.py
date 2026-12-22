from django.conf import settings
from django.http import Http404
from drf_spectacular.utils import OpenApiTypes, extend_schema
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthCheckView(APIView):
    """Public liveness check endpoint verifying /api/v1/ routing and JSON rendering."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        tags=['System'],
        summary='API v1 health check',
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        return Response({'status': 'ok', 'version': 'v1'})


class _DebugOnlySchemaMixin:
    """Expose interactive OpenAPI schema and documentation only when DEBUG is enabled."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def dispatch(self, request, *args, **kwargs):
        if not settings.DEBUG:
            raise Http404('API documentation is disabled outside development mode.')
        return super().dispatch(request, *args, **kwargs)


class DebugOnlySpectacularAPIView(_DebugOnlySchemaMixin, SpectacularAPIView):
    """Serve OpenAPI 3 schema JSON/YAML in development mode."""


class DebugOnlySpectacularSwaggerView(_DebugOnlySchemaMixin, SpectacularSwaggerView):
    """Serve interactive Swagger UI documentation in development mode."""


class DebugOnlySpectacularRedocView(_DebugOnlySchemaMixin, SpectacularRedocView):
    """Serve Redoc API documentation in development mode."""
