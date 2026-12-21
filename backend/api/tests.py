from django.urls import reverse
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.test import APITestCase

from .exceptions import api_exception_handler


class ApiV1FoundationTests(APITestCase):
    """Verify /api/v1/ routing, health check response, and standard error envelope."""

    def test_health_check_returns_ok_without_authentication(self):
        response = self.client.get(reverse('api_v1_health'))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {'status': 'ok', 'version': 'v1'})

    def test_exception_handler_formats_detail_error_envelope(self):
        response = api_exception_handler(PermissionDenied('Access denied.'), {})

        self.assertIsNotNone(response)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            response.data,
            {
                'error': {
                    'code': 'permission_denied',
                    'message': 'Access denied.',
                    'details': {},
                }
            },
        )

    def test_exception_handler_formats_field_validation_errors(self):
        response = api_exception_handler(ValidationError({'title': ['This field is required.']}), {})

        self.assertIsNotNone(response)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['error']['code'], 'invalid')
        self.assertEqual(response.data['error']['message'], 'Validation failed.')
        self.assertIn('title', response.data['error']['details'])
