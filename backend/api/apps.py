from django.apps import AppConfig


class ApiConfig(AppConfig):
    """Django application configuration for the versioned JSON API."""

    default_auto_field = 'django.db.models.BigAutoField'
    name = 'api'
