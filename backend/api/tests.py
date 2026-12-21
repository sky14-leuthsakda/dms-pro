from tempfile import TemporaryDirectory

import pyotp
from cryptography.fernet import Fernet
from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.test import APITestCase

from accounts.models import Department
from accounts.services import auth_service
from documents.models import AuditLog, Category, Document, DocumentTemplate, Notification
from signatures.models import SignatureRequest
from .exceptions import api_exception_handler

TEST_FERNET_KEY = Fernet.generate_key().decode()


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


class ApiV1AuthTests(APITestCase):
    """Verify JWT login, brute-force lockout, 2FA TOTP flow, refresh, logout, and /me."""

    def setUp(self):
        cache.clear()
        self.dept = Department.objects.create(name='Engineering', code='ENG')
        self.user = auth_service.create_user_account(
            username='api_emp',
            password='StrongPassword123!',
            email='emp@example.com',
            first_name='Somsack',
            last_name='Vong',
            role='user',
            department=self.dept,
        )

    def test_login_me_refresh_and_logout_with_audit_logs(self):
        login_resp = self.client.post(
            reverse('api_v1_auth_login'),
            {'username': 'api_emp', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        data = login_resp.json()
        self.assertFalse(data['require2fa'])
        self.assertEqual(data['user']['department'], 'Engineering')
        self.assertEqual(data['user']['role'], 'user')
        access = data['tokens']['accessToken']
        refresh = data['tokens']['refreshToken']

        # Authenticated /auth/me/
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        me_resp = self.client.get(reverse('api_v1_auth_me'))
        self.assertEqual(me_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(me_resp.json()['username'], 'api_emp')

        # Refresh token rotation
        refresh_resp = self.client.post(
            reverse('api_v1_auth_refresh'),
            {'refreshToken': refresh},
            format='json',
        )
        self.assertEqual(refresh_resp.status_code, status.HTTP_200_OK)
        new_refresh = refresh_resp.json()['refreshToken']
        new_access = refresh_resp.json()['accessToken']

        # Logout blacklists refresh token and records logout audit log
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {new_access}')
        logout_resp = self.client.post(
            reverse('api_v1_auth_logout'),
            {'refreshToken': new_refresh},
            format='json',
        )
        self.assertEqual(logout_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(AuditLog.objects.filter(user=self.user, action='login').exists())
        self.assertTrue(AuditLog.objects.filter(user=self.user, action='logout').exists())

        # Reusing blacklisted refresh token must fail
        reuse_resp = self.client.post(
            reverse('api_v1_auth_refresh'),
            {'refreshToken': new_refresh},
            format='json',
        )
        self.assertEqual(reuse_resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_2fa_login_requires_valid_totp_before_issuing_jwt(self):
        two_factor = auth_service.setup_user_two_factor(self.user)
        auth_service.enable_user_two_factor(two_factor)

        step1 = self.client.post(
            reverse('api_v1_auth_login'),
            {'username': 'api_emp', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(step1.status_code, status.HTTP_200_OK)
        self.assertTrue(step1.json()['require2fa'])
        self.assertIsNone(step1.json()['tokens'])
        temp_token = step1.json()['tempToken']

        # Wrong TOTP code rejected
        bad_step2 = self.client.post(
            reverse('api_v1_auth_2fa_verify'),
            {'tempToken': temp_token, 'code': '000000'},
            format='json',
        )
        self.assertEqual(bad_step2.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid TOTP code issues tokens
        valid_code = pyotp.TOTP(two_factor.secret_key).now()
        ok_step2 = self.client.post(
            reverse('api_v1_auth_2fa_verify'),
            {'tempToken': temp_token, 'code': valid_code},
            format='json',
        )
        self.assertEqual(ok_step2.status_code, status.HTTP_200_OK)
        self.assertFalse(ok_step2.json()['require2fa'])
        self.assertIn('accessToken', ok_step2.json()['tokens'])

    def test_login_lockout_returns_429_after_max_attempts(self):
        for _ in range(auth_service.MAX_LOGIN_ATTEMPTS):
            resp = self.client.post(
                reverse('api_v1_auth_login'),
                {'username': 'api_emp', 'password': 'WrongPassword'},
                format='json',
            )
        self.assertEqual(resp.status_code, status.HTTP_429_TOO_MANY_REQUESTS)


class ApiV1DocumentsTemplatesAndSignaturesTests(APITestCase):
    """Verify Space Scope, encrypted upload/download, templates, signatures, and audit log API."""

    def setUp(self):
        cache.clear()
        self.temp_dir = TemporaryDirectory()
        self.override = override_settings(
            MEDIA_ROOT=self.temp_dir.name,
            FILE_ENCRYPTION_KEY=TEST_FERNET_KEY,
        )
        self.override.enable()
        self.addCleanup(self.override.disable)
        self.addCleanup(self.temp_dir.cleanup)

        self.dept_fin = Department.objects.create(name='Finance', code='FIN')
        self.dept_hr = Department.objects.create(name='HR', code='HR')
        self.category = Category.objects.create(name='Contracts')

        self.fin_emp = auth_service.create_user_account(
            username='fin_emp_api',
            password='Password123!',
            role='user',
            department=self.dept_fin,
        )
        self.hr_emp = auth_service.create_user_account(
            username='hr_emp_api',
            password='Password123!',
            role='user',
            department=self.dept_hr,
        )
        self.ceo = auth_service.create_user_account(
            username='ceo_api',
            password='Password123!',
            role='ceo',
        )

        self.org_template = DocumentTemplate.objects.create(
            title='Leave Request Form',
            description='Standard HR form',
            file=SimpleUploadedFile('leave_form.pdf', b'%PDF-1.4 template', content_type='application/pdf'),
            category=self.category,
            created_by=self.ceo,
            file_size=17,
        )
        self.fin_template = DocumentTemplate.objects.create(
            title='Finance Ledger Template',
            file=SimpleUploadedFile('ledger.xlsx', b'xlsxbytes', content_type='application/vnd.ms-excel'),
            department=self.dept_fin,
            created_by=self.ceo,
            file_size=9,
        )

    def _auth_as(self, user):
        from rest_framework_simplejwt.tokens import RefreshToken

        token = str(RefreshToken.for_user(user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_upload_space_scope_file_stream_and_soft_delete(self):
        self._auth_as(self.fin_emp)
        upload_resp = self.client.post(
            reverse('api_v1_document_upload'),
            {
                'title': 'Q4 Budget Proposal',
                'description': 'Finance internal budget',
                'category': self.category.pk,
                'confidentiality': 'internal',
                'file': SimpleUploadedFile('budget.pdf', b'%PDF-1.4 budget bytes', content_type='application/pdf'),
            },
            format='multipart',
        )
        self.assertEqual(upload_resp.status_code, status.HTTP_201_CREATED)
        doc_id = upload_resp.json()['id']
        self.assertEqual(upload_resp.json()['department']['code'], 'FIN')
        self.assertTrue(AuditLog.objects.filter(user=self.fin_emp, action='upload', document_id=doc_id).exists())

        # Paginated list works and includes server-side counts/flags
        list_resp = self.client.get(reverse('api_v1_document_list'))
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(list_resp.json()['count'], 1)

        # HR employee cannot view or download Finance internal document
        self._auth_as(self.hr_emp)
        self.assertEqual(
            self.client.get(reverse('api_v1_document_detail', args=[doc_id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.get(reverse('api_v1_document_file', args=[doc_id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(self.client.get(reverse('api_v1_document_list')).json()['count'], 0)

        # Owner can preview decrypted file and preview is recorded in AuditLog
        self._auth_as(self.fin_emp)
        file_resp = self.client.get(reverse('api_v1_document_file', args=[doc_id]))
        self.assertEqual(file_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(file_resp.content, b'%PDF-1.4 budget bytes')
        self.assertTrue(AuditLog.objects.filter(user=self.fin_emp, action='preview', document_id=doc_id).exists())

        # Soft delete & restore
        self.assertEqual(self.client.delete(reverse('api_v1_document_detail', args=[doc_id])).status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(reverse('api_v1_document_trash')).json()['count'], 1)
        self.assertEqual(self.client.post(reverse('api_v1_document_restore', args=[doc_id])).status_code, status.HTTP_200_OK)

    def test_templates_are_scoped_to_org_and_department(self):
        self._auth_as(self.hr_emp)
        hr_templates = self.client.get(reverse('api_v1_template_list'))
        self.assertEqual(hr_templates.status_code, status.HTTP_200_OK)
        self.assertEqual(hr_templates.json()['count'], 1)
        self.assertEqual(hr_templates.json()['results'][0]['id'], self.org_template.pk)

        # HR employee cannot download Finance-only template
        self.assertEqual(
            self.client.get(reverse('api_v1_template_download', args=[self.fin_template.pk])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # Finance employee sees both org and Finance templates and can download
        self._auth_as(self.fin_emp)
        fin_templates = self.client.get(reverse('api_v1_template_list'))
        self.assertEqual(fin_templates.json()['count'], 2)
        dl_resp = self.client.get(reverse('api_v1_template_download', args=[self.fin_template.pk]))
        self.assertEqual(dl_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(dl_resp.content, b'xlsxbytes')

    def test_signature_workflow_and_audit_log_rbac(self):
        doc = Document.objects.create(
            title='Expense Approval',
            file=SimpleUploadedFile('expense.pdf', b'%PDF-1.4 expense', content_type='application/pdf'),
            status='review',
            confidentiality='internal',
            department=self.dept_fin,
            uploaded_by=self.fin_emp,
            file_size=16,
        )

        # Employee sends signature request to CEO
        self._auth_as(self.fin_emp)
        req_resp = self.client.post(
            reverse('api_v1_signature_request_create', args=[doc.pk]),
            {'assignedTo': self.ceo.pk, 'message': 'Please approve Q4 expense'},
            format='json',
        )
        self.assertEqual(req_resp.status_code, status.HTTP_201_CREATED)
        req_id = req_resp.json()['id']

        # HR employee cannot sign CEO's request
        self._auth_as(self.hr_emp)
        forbidden_sign = self.client.post(
            reverse('api_v1_signature_sign', args=[req_id]),
            {'signature': 'data:image/png;base64,fake'},
            format='json',
        )
        self.assertEqual(forbidden_sign.status_code, status.HTTP_403_FORBIDDEN)

        # Regular employee cannot query /api/v1/audit-logs/
        self.assertEqual(self.client.get(reverse('api_v1_audit_logs')).status_code, status.HTTP_403_FORBIDDEN)

        # CEO sees pending request and signs it
        self._auth_as(self.ceo)
        pending_resp = self.client.get(reverse('api_v1_signatures_pending'))
        self.assertEqual(pending_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(pending_resp.json()['count'], 1)

        sign_resp = self.client.post(
            reverse('api_v1_signature_sign', args=[req_id]),
            {'signature': 'data:image/png;base64,signedbytes', 'signerTitle': 'CEO'},
            format='json',
        )
        self.assertEqual(sign_resp.status_code, status.HTTP_200_OK)
        cert_id = sign_resp.json()['signature']['certificateId']

        doc.refresh_from_db()
        self.assertEqual(doc.status, 'approved')
        self.assertTrue(AuditLog.objects.filter(user=self.ceo, action='sign', document=doc).exists())

        # Certificate verification works
        cert_resp = self.client.get(reverse('api_v1_signature_certificate', args=[cert_id]))
        self.assertEqual(cert_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(cert_resp.json()['isDocumentIntact'])

        # CEO can read audit logs via API
        audit_resp = self.client.get(reverse('api_v1_audit_logs'))
        self.assertEqual(audit_resp.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(audit_resp.json()['count'], 1)

    def test_decline_signature_request_updates_status_and_logs_audit(self):
        doc = Document.objects.create(
            title='Declinable Memo',
            file=SimpleUploadedFile('memo.pdf', b'%PDF-1.4 memo', content_type='application/pdf'),
            status='review',
            confidentiality='internal',
            department=self.dept_fin,
            uploaded_by=self.fin_emp,
            file_size=13,
        )
        sig_req = SignatureRequest.objects.create(
            document=doc,
            requester=self.fin_emp,
            assigned_to=self.ceo,
        )

        self._auth_as(self.ceo)
        decline_resp = self.client.post(
            reverse('api_v1_signature_decline', args=[sig_req.pk]),
            {'reason': 'Missing budget breakdown'},
            format='json',
        )
        self.assertEqual(decline_resp.status_code, status.HTTP_200_OK)
        sig_req.refresh_from_db()
        self.assertEqual(sig_req.status, 'declined')
        self.assertTrue(AuditLog.objects.filter(user=self.ceo, action='decline', document=doc).exists())


class ApiV1NotificationAndEmailTests(APITestCase):
    """Verify real-time SSE notifications, REST inbox/read actions, and email delivery."""

    def setUp(self):
        cache.clear()
        self.temp_dir = TemporaryDirectory()
        self.override = override_settings(
            MEDIA_ROOT=self.temp_dir.name,
            FILE_ENCRYPTION_KEY=TEST_FERNET_KEY,
            NOTIFICATIONS_EMAIL_ASYNC=False,
            EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
            SITE_URL='https://dms.example.com',
        )
        self.override.enable()
        self.addCleanup(self.override.disable)
        self.addCleanup(self.temp_dir.cleanup)

        self.dept = Department.objects.create(name='Operations', code='OPS')
        self.admin = auth_service.create_user_account(
            username='notify_admin',
            password='Password123!',
            email='admin@example.com',
            role='admin',
        )
        self.emp = auth_service.create_user_account(
            username='notify_emp',
            password='Password123!',
            email='emp@example.com',
            role='user',
            department=self.dept,
        )
        self.ceo = auth_service.create_user_account(
            username='notify_ceo',
            password='Password123!',
            email='ceo@example.com',
            role='ceo',
        )

    def _auth_as(self, user):
        from rest_framework_simplejwt.tokens import RefreshToken

        token = str(RefreshToken.for_user(user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_upload_and_signature_trigger_notifications_and_emails(self):
        self._auth_as(self.emp)
        with self.captureOnCommitCallbacks(execute=True):
            upload_resp = self.client.post(
                reverse('api_v1_document_upload'),
                {
                    'title': 'Ops SOP',
                    'confidentiality': 'internal',
                    'file': SimpleUploadedFile('sop.pdf', b'%PDF-1.4 sop', content_type='application/pdf'),
                },
                format='multipart',
            )
        self.assertEqual(upload_resp.status_code, status.HTTP_201_CREATED)
        doc_id = upload_resp.json()['id']

        # Admin received upload notification + email with configured SITE_URL
        self.assertTrue(Notification.objects.filter(recipient=self.admin, notification_type='doc_upload').exists())
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('https://dms.example.com/detail/', mail.outbox[0].body)

        # Employee requests CEO signature -> CEO receives notification + email
        with self.captureOnCommitCallbacks(execute=True):
            req_resp = self.client.post(
                reverse('api_v1_signature_request_create', args=[doc_id]),
                {'assignedTo': self.ceo.pk, 'message': 'Please review and sign'},
                format='json',
            )
        self.assertEqual(req_resp.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Notification.objects.filter(recipient=self.ceo, notification_type='sig_request').exists())
        self.assertEqual(len(mail.outbox), 2)
        self.assertIn('ceo@example.com', mail.outbox[1].to)

    def test_notification_rest_endpoints_sse_stream_and_isolation(self):
        notif = Notification.objects.create(
            recipient=self.ceo,
            actor=self.emp,
            notification_type='sig_request',
            title='Sign needed',
            message='Please sign contract',
        )

        # Other user cannot read or mark CEO's notification
        self._auth_as(self.emp)
        self.assertEqual(self.client.get(reverse('api_v1_notifications')).json()['count'], 0)
        self.assertEqual(
            self.client.post(reverse('api_v1_notification_read', args=[notif.pk])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # CEO sees SSE event stream with Accept: text/event-stream
        self._auth_as(self.ceo)
        sse_resp = self.client.get(
            f"{reverse('api_v1_notifications_stream')}?once=1",
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(sse_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(sse_resp['Content-Type'], 'text/event-stream')
        self.assertEqual(sse_resp['X-Accel-Buffering'], 'no')
        sse_body = b''.join(sse_resp.streaming_content).decode('utf-8')
        self.assertIn('event: connected', sse_body)
        self.assertIn('event: notification', sse_body)
        self.assertIn('Sign needed', sse_body)

        # Mark single and mark all read
        list_resp = self.client.get(reverse('api_v1_notifications'))
        self.assertEqual(list_resp.json()['unreadCount'], 1)

        read_resp = self.client.post(reverse('api_v1_notification_read', args=[notif.pk]))
        self.assertEqual(read_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(read_resp.json()['unreadCount'], 0)

        Notification.objects.create(
            recipient=self.ceo,
            notification_type='doc_comment',
            title='New comment',
        )
        read_all_resp = self.client.post(reverse('api_v1_notifications_read_all'))
        self.assertEqual(read_all_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(read_all_resp.json()['updated'], 1)
        self.assertEqual(read_all_resp.json()['unreadCount'], 0)
