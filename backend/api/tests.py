import base64
import io
from tempfile import TemporaryDirectory
from unittest.mock import patch

import pyotp
from cryptography.fernet import Fernet
from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image
from pypdf import PdfReader
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.test import APITestCase

from accounts.models import Department
from accounts.services import auth_service
from documents.models import AuditLog, Category, Document, DocumentTemplate, DocumentVersion, Notification
from signatures.models import DocumentSignature, OrganizationStamp, PersonalSignature, SignatureRequest
from .exceptions import api_exception_handler

TEST_FERNET_KEY = Fernet.generate_key().decode()


def _make_png_bytes(color=(37, 99, 235), size=(24, 24)):
    buf = io.BytesIO()
    Image.new('RGBA', size, color).save(buf, format='PNG')
    return buf.getvalue()


def _make_minimal_pdf_bytes():
    from reportlab.pdfgen import canvas

    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.drawString(72, 720, 'DMS Pro Integration Test PDF')
    c.showPage()
    c.save()
    return buf.getvalue()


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
        self.assertEqual(
            self.client.delete(reverse('api_v1_document_detail', args=[doc_id])).status_code, status.HTTP_200_OK
        )
        self.assertEqual(self.client.get(reverse('api_v1_document_trash')).json()['count'], 1)
        self.assertEqual(
            self.client.post(reverse('api_v1_document_restore', args=[doc_id])).status_code, status.HTTP_200_OK
        )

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


class ApiV1SecurityHardeningTests(APITestCase):
    """Verify throttling, 2FA single-use tokens, IP spoofing protection, and upload/header hardening."""

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.temp_dir = TemporaryDirectory()
        self.override = override_settings(
            MEDIA_ROOT=self.temp_dir.name,
            FILE_ENCRYPTION_KEY=TEST_FERNET_KEY,
        )
        self.override.enable()
        self.addCleanup(self.override.disable)
        self.addCleanup(self.temp_dir.cleanup)

        self.dept = Department.objects.create(name='Security', code='SEC')
        self.user = auth_service.create_user_account(
            username='sec_user',
            password='StrongPassword123!',
            email='sec@example.com',
            role='user',
            department=self.dept,
        )

    def _auth_as(self, user):
        from rest_framework_simplejwt.tokens import RefreshToken

        token = str(RefreshToken.for_user(user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_drf_throttling_returns_429_on_excessive_requests(self):
        cache.clear()
        url = reverse('api_v1_auth_password_reset')
        for _ in range(10):
            resp = self.client.post(url, {'email': 'nobody@example.com'}, format='json')
            self.assertEqual(resp.status_code, status.HTTP_200_OK)

        throttled_resp = self.client.post(url, {'email': 'nobody@example.com'}, format='json')
        self.assertEqual(throttled_resp.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_2fa_temp_token_is_single_use(self):
        two_factor = auth_service.setup_user_two_factor(self.user)
        auth_service.enable_user_two_factor(two_factor)

        step1 = self.client.post(
            reverse('api_v1_auth_login'),
            {'username': 'sec_user', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(step1.status_code, status.HTTP_200_OK)
        temp_token = step1.json()['tempToken']

        code = pyotp.TOTP(two_factor.secret_key).now()
        first_use = self.client.post(
            reverse('api_v1_auth_2fa_verify'),
            {'tempToken': temp_token, 'code': code},
            format='json',
        )
        self.assertEqual(first_use.status_code, status.HTTP_200_OK)

        second_use = self.client.post(
            reverse('api_v1_auth_2fa_verify'),
            {'tempToken': temp_token, 'code': code},
            format='json',
        )
        self.assertEqual(second_use.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(second_use.json()['error']['code'], 'temp_token_used')

    def test_spoofed_x_forwarded_for_does_not_forge_audit_or_signature_ip(self):
        doc = Document.objects.create(
            title='IP Check Doc',
            file=SimpleUploadedFile('ipdoc.pdf', _make_minimal_pdf_bytes(), content_type='application/pdf'),
            status='review',
            confidentiality='internal',
            department=self.dept,
            uploaded_by=self.user,
            file_size=100,
        )
        sig_req = SignatureRequest.objects.create(
            document=doc,
            requester=self.user,
            assigned_to=self.user,
        )
        png_b64 = base64.b64encode(_make_png_bytes()).decode('ascii')

        self._auth_as(self.user)
        with override_settings(TRUSTED_PROXY_IPS=[]):
            sign_resp = self.client.post(
                reverse('api_v1_signature_sign', args=[sig_req.pk]),
                {'signature': f'data:image/png;base64,{png_b64}', 'signerTitle': 'Engineer'},
                format='json',
                REMOTE_ADDR='198.51.100.10',
                HTTP_X_FORWARDED_FOR='203.0.113.99',
            )
            self.assertEqual(sign_resp.status_code, status.HTTP_200_OK)

        sig = DocumentSignature.objects.get(document=doc)
        log = AuditLog.objects.filter(document=doc, action='sign').latest('created_at')
        self.assertEqual(sig.ip_address, '198.51.100.10')
        self.assertEqual(log.ip_address, '198.51.100.10')

        # Trusted proxy allows reading leftmost valid X-Forwarded-For IP
        with override_settings(TRUSTED_PROXY_IPS=['10.0.0.1']):
            self.client.get(
                reverse('api_v1_document_file', args=[doc.pk]),
                REMOTE_ADDR='10.0.0.1',
                HTTP_X_FORWARDED_FOR='203.0.113.55, 10.0.0.1',
            )
        preview_log = AuditLog.objects.filter(document=doc, action='preview').latest('created_at')
        self.assertEqual(preview_log.ip_address, '203.0.113.55')

    def test_disguised_uploads_rejected_and_unsafe_download_headers_sanitized(self):
        self._auth_as(self.user)

        # Disguised non-PDF upload rejected
        bad_pdf = self.client.post(
            reverse('api_v1_document_upload'),
            {
                'title': 'Fake PDF',
                'file': SimpleUploadedFile('evil.pdf', b'<script>alert(1)</script>', content_type='application/pdf'),
            },
            format='multipart',
        )
        self.assertEqual(bad_pdf.status_code, status.HTTP_400_BAD_REQUEST)

        # Disguised non-image upload rejected
        bad_img = self.client.post(
            reverse('api_v1_document_upload'),
            {
                'title': 'Fake PNG',
                'file': SimpleUploadedFile('evil.png', b'not-a-png-payload', content_type='image/png'),
            },
            format='multipart',
        )
        self.assertEqual(bad_img.status_code, status.HTTP_400_BAD_REQUEST)

        # Unsafe filename characters sanitized in Content-Disposition across file/version/template/cert PDF endpoints
        doc = Document.objects.create(
            title='Header Sanitization',
            file=SimpleUploadedFile('safe.pdf', _make_minimal_pdf_bytes(), content_type='application/pdf'),
            confidentiality='internal',
            department=self.dept,
            uploaded_by=self.user,
            file_size=100,
        )
        with patch.object(Document, 'filename', return_value='bad\r\n"name.pdf'):
            file_resp = self.client.get(f"{reverse('api_v1_document_file', args=[doc.pk])}?download=1")
        self.assertEqual(file_resp.status_code, status.HTTP_200_OK)
        cd = file_resp['Content-Disposition']
        self.assertNotIn('\r', cd)
        self.assertNotIn('\n', cd)
        self.assertEqual(cd.count('"'), 2)

        version = DocumentVersion.objects.create(
            document=doc,
            file=SimpleUploadedFile('ver.pdf', _make_minimal_pdf_bytes(), content_type='application/pdf'),
            version_number=1,
            file_size=100,
            edited_by=self.user,
        )
        with patch.object(DocumentVersion, 'filename', return_value='ver\r\n"evil.pdf'):
            ver_resp = self.client.get(
                f"{reverse('api_v1_document_version_file', args=[doc.pk, version.pk])}?download=1"
            )
        self.assertEqual(ver_resp.status_code, status.HTTP_200_OK)
        ver_cd = ver_resp['Content-Disposition']
        self.assertNotIn('\r', ver_cd)
        self.assertNotIn('\n', ver_cd)
        self.assertEqual(ver_cd.count('"'), 2)

        tpl = DocumentTemplate.objects.create(
            title='Sanitized Template',
            file=SimpleUploadedFile('tpl.pdf', _make_minimal_pdf_bytes(), content_type='application/pdf'),
            created_by=self.user,
            file_size=100,
        )
        with patch.object(DocumentTemplate, 'filename', return_value='tpl\r\n"bad.pdf'):
            tpl_resp = self.client.get(reverse('api_v1_template_download', args=[tpl.pk]))
        self.assertEqual(tpl_resp.status_code, status.HTTP_200_OK)
        tpl_cd = tpl_resp['Content-Disposition']
        self.assertNotIn('\r', tpl_cd)
        self.assertNotIn('\n', tpl_cd)
        self.assertEqual(tpl_cd.count('"'), 2)

        sig = DocumentSignature.objects.create(
            document=doc,
            signer=self.user,
            signer_title='Tester',
            signature_image_data='data:image/png;base64,' + base64.b64encode(_make_png_bytes()).decode('ascii'),
            document_hash='abc123',
            certificate_id='CERT-HEADER"INJECT',
        )
        cert_pdf_resp = self.client.get(reverse('api_v1_signature_certificate_pdf', args=[sig.certificate_id]))
        self.assertEqual(cert_pdf_resp.status_code, status.HTTP_200_OK)
        cert_cd = cert_pdf_resp['Content-Disposition']
        self.assertNotIn('\r', cert_cd)
        self.assertNotIn('\n', cert_cd)
        self.assertEqual(cert_cd.count('"'), 2)


class ApiV1AuthSelfServiceAndDashboardTests(APITestCase):
    """Verify email/username login, self-service auth APIs, dashboard summary, and version file API."""

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.temp_dir = TemporaryDirectory()
        self.override = override_settings(
            MEDIA_ROOT=self.temp_dir.name,
            FILE_ENCRYPTION_KEY=TEST_FERNET_KEY,
            EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
            SITE_URL='https://dms.example.com',
        )
        self.override.enable()
        self.addCleanup(self.override.disable)
        self.addCleanup(self.temp_dir.cleanup)

        self.dept_fin = Department.objects.create(name='Finance', code='FIN')
        self.dept_hr = Department.objects.create(name='HR', code='HR')
        self.user = auth_service.create_user_account(
            username='alice_fin',
            password='StrongPassword123!',
            email='alice@example.com',
            first_name='Alice',
            last_name='Lao',
            role='user',
            department=self.dept_fin,
        )
        self.other_user = auth_service.create_user_account(
            username='bob_hr',
            password='StrongPassword123!',
            email='bob@example.com',
            role='user',
            department=self.dept_hr,
        )

    def _auth_as(self, user):
        from rest_framework_simplejwt.tokens import RefreshToken

        token = str(RefreshToken.for_user(user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_login_with_email_or_username_and_duplicate_email_rejected(self):
        email_login = self.client.post(
            reverse('api_v1_auth_login'),
            {'username': 'ALICE@EXAMPLE.COM', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(email_login.status_code, status.HTTP_200_OK)
        self.assertEqual(email_login.json()['user']['username'], 'alice_fin')
        self.assertIsNone(email_login.json()['user']['avatarUrl'])

        email_field_login = self.client.post(
            reverse('api_v1_auth_login'),
            {'email': 'alice@example.com', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(email_field_login.status_code, status.HTTP_200_OK)

        # Duplicate email rejected on PATCH /api/v1/auth/me/
        self._auth_as(self.user)
        dup_resp = self.client.patch(
            reverse('api_v1_auth_me'),
            {'email': 'BOB@example.com'},
            format='json',
        )
        self.assertEqual(dup_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid profile update succeeds and cannot escalate role
        ok_resp = self.client.patch(
            reverse('api_v1_auth_me'),
            {'firstName': 'Alicia', 'lastName': 'Vong', 'email': 'alicia@example.com', 'role': 'admin'},
            format='json',
        )
        self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_resp.json()['firstName'], 'Alicia')
        self.assertEqual(ok_resp.json()['email'], 'alicia@example.com')
        self.assertEqual(ok_resp.json()['role'], 'user')

    def test_avatar_upload_and_download_validation(self):
        self._auth_as(self.user)
        self.assertEqual(self.client.get(reverse('api_v1_auth_me_avatar')).status_code, status.HTTP_404_NOT_FOUND)

        bad_avatar = self.client.post(
            reverse('api_v1_auth_me_avatar'),
            {'avatar': SimpleUploadedFile('fake.png', b'not-an-image', content_type='image/png')},
            format='multipart',
        )
        self.assertEqual(bad_avatar.status_code, status.HTTP_400_BAD_REQUEST)

        png_bytes = _make_png_bytes()
        mismatched_ext_avatar = self.client.post(
            reverse('api_v1_auth_me_avatar'),
            {'avatar': SimpleUploadedFile('png_as.jpg', png_bytes, content_type='image/jpeg')},
            format='multipart',
        )
        self.assertEqual(mismatched_ext_avatar.status_code, status.HTTP_400_BAD_REQUEST)

        upload_resp = self.client.post(
            reverse('api_v1_auth_me_avatar'),
            {'avatar': SimpleUploadedFile('avatar.png', png_bytes, content_type='image/png')},
            format='multipart',
        )
        self.assertEqual(upload_resp.status_code, status.HTTP_200_OK)
        self.assertIn('/api/v1/auth/me/avatar/', upload_resp.json()['avatarUrl'])

        get_avatar = self.client.get(reverse('api_v1_auth_me_avatar'))
        self.assertEqual(get_avatar.status_code, status.HTTP_200_OK)
        self.assertEqual(get_avatar['Cache-Control'], 'private, no-store')
        self.assertEqual(b''.join(get_avatar.streaming_content), png_bytes)

    def test_change_password_and_password_reset_flow(self):
        self._auth_as(self.user)

        wrong_pw = self.client.post(
            reverse('api_v1_auth_change_password'),
            {'currentPassword': 'WrongPassword!', 'newPassword': 'NewStrongPassword123!'},
            format='json',
        )
        self.assertEqual(wrong_pw.status_code, status.HTTP_400_BAD_REQUEST)

        mismatch_pw = self.client.post(
            reverse('api_v1_auth_change_password'),
            {
                'currentPassword': 'StrongPassword123!',
                'newPassword': 'NewStrongPassword123!',
                'confirmPassword': 'DifferentPassword123!',
            },
            format='json',
        )
        self.assertEqual(mismatch_pw.status_code, status.HTTP_400_BAD_REQUEST)

        ok_pw = self.client.post(
            reverse('api_v1_auth_change_password'),
            {
                'currentPassword': 'StrongPassword123!',
                'newPassword': 'NewStrongPassword123!',
                'confirmPassword': 'NewStrongPassword123!',
            },
            format='json',
        )
        self.assertEqual(ok_pw.status_code, status.HTTP_200_OK)

        # Password reset request dispatches email to mail.outbox
        self.client.credentials()
        reset_req = self.client.post(
            reverse('api_v1_auth_password_reset'),
            {'email': 'ALICE@example.com'},
            format='json',
        )
        self.assertEqual(reset_req.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        body = mail.outbox[0].body
        self.assertIn('uid=', body)
        self.assertIn('token=', body)

        # Extract uid & token from email body URL
        query_part = body.split('reset-password?', 1)[1].splitlines()[0]
        params = dict(pair.split('=', 1) for pair in query_part.split('&'))

        # Bad token fails with 400
        bad_confirm = self.client.post(
            reverse('api_v1_auth_password_reset_confirm'),
            {'uid': params['uid'], 'token': 'invalid-token', 'newPassword': 'ResetPassword123!'},
            format='json',
        )
        self.assertEqual(bad_confirm.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid confirm updates password
        ok_confirm = self.client.post(
            reverse('api_v1_auth_password_reset_confirm'),
            {
                'uid': params['uid'],
                'token': params['token'],
                'newPassword': 'ResetPassword123!',
                'confirmPassword': 'ResetPassword123!',
            },
            format='json',
        )
        self.assertEqual(ok_confirm.status_code, status.HTTP_200_OK)

        login_after = self.client.post(
            reverse('api_v1_auth_login'),
            {'username': 'alice@example.com', 'password': 'ResetPassword123!'},
            format='json',
        )
        self.assertEqual(login_after.status_code, status.HTTP_200_OK)

    def test_2fa_setup_and_disable_endpoints(self):
        self._auth_as(self.user)
        setup_get = self.client.get(reverse('api_v1_auth_2fa_setup'))
        self.assertEqual(setup_get.status_code, status.HTTP_200_OK)
        self.assertFalse(setup_get.json()['isEnabled'])
        secret = setup_get.json()['secretKey']
        self.assertTrue(setup_get.json()['otpauthUri'].startswith('otpauth://'))
        self.assertTrue(setup_get.json()['qrCodeBase64'])

        # Wrong TOTP code rejected
        bad_enable = self.client.post(
            reverse('api_v1_auth_2fa_setup'),
            {'code': '000000'},
            format='json',
        )
        self.assertEqual(bad_enable.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid TOTP code enables 2FA
        code = pyotp.TOTP(secret).now()
        ok_enable = self.client.post(
            reverse('api_v1_auth_2fa_setup'),
            {'code': code},
            format='json',
        )
        self.assertEqual(ok_enable.status_code, status.HTTP_200_OK)
        self.assertTrue(ok_enable.json()['isEnabled'])

        # Wrong password rejected on disable
        bad_disable = self.client.post(
            reverse('api_v1_auth_2fa_disable'),
            {'password': 'WrongPassword!'},
            format='json',
        )
        self.assertEqual(bad_disable.status_code, status.HTTP_400_BAD_REQUEST)

        ok_disable = self.client.post(
            reverse('api_v1_auth_2fa_disable'),
            {'password': 'StrongPassword123!', 'code': pyotp.TOTP(secret).now()},
            format='json',
        )
        self.assertEqual(ok_disable.status_code, status.HTTP_200_OK)
        self.assertFalse(ok_disable.json()['isEnabled'])

    def test_dashboard_summary_and_version_file_download_enforce_space_scope(self):
        fin_doc = Document.objects.create(
            title='Finance Policy',
            file=SimpleUploadedFile('fin_v2.pdf', _make_minimal_pdf_bytes(), content_type='application/pdf'),
            confidentiality='internal',
            department=self.dept_fin,
            uploaded_by=self.user,
            file_size=100,
        )
        v1 = DocumentVersion.objects.create(
            document=fin_doc,
            file=SimpleUploadedFile('fin_v1.pdf', b'%PDF-1.4 version1-bytes', content_type='application/pdf'),
            version_number=1,
            file_size=23,
            note='Initial draft',
            edited_by=self.user,
        )
        Document.objects.create(
            title='Public Notice',
            file=SimpleUploadedFile('public.pdf', _make_minimal_pdf_bytes(), content_type='application/pdf'),
            confidentiality='public',
            uploaded_by=self.other_user,
            file_size=100,
        )
        DocumentTemplate.objects.create(
            title='Org Starter',
            file=SimpleUploadedFile('starter.pdf', _make_minimal_pdf_bytes(), content_type='application/pdf'),
            created_by=self.user,
            file_size=100,
        )
        SignatureRequest.objects.create(
            document=fin_doc,
            requester=self.other_user,
            assigned_to=self.user,
            message='Please sign',
        )
        Notification.objects.create(
            recipient=self.user,
            actor=self.other_user,
            notification_type='sig_request',
            title='Signature needed',
            document=fin_doc,
        )

        # Finance owner sees both documents + pending signature + unread notification
        self._auth_as(self.user)
        summary = self.client.get(reverse('api_v1_dashboard_summary'))
        self.assertEqual(summary.status_code, status.HTTP_200_OK)
        data = summary.json()
        self.assertEqual(data['user']['username'], 'alice_fin')
        self.assertEqual(data['counts']['accessibleDocuments'], 2)
        self.assertEqual(data['counts']['personalDocuments'], 1)
        self.assertEqual(data['counts']['departmentDocuments'], 1)
        self.assertEqual(data['counts']['publicDocuments'], 1)
        self.assertEqual(data['counts']['pendingSignatures'], 1)
        self.assertEqual(data['counts']['unreadNotifications'], 1)
        self.assertEqual(data['counts']['templatesCount'], 1)
        self.assertEqual(len(data['recentDocuments']), 2)
        self.assertEqual(len(data['pendingSignatureRequests']), 1)
        self.assertEqual(len(data['recentNotifications']), 1)

        # Version file download succeeds for permitted user and logs download
        ver_dl = self.client.get(f"{reverse('api_v1_document_version_file', args=[fin_doc.pk, v1.pk])}?download=1")
        self.assertEqual(ver_dl.status_code, status.HTTP_200_OK)
        self.assertEqual(ver_dl.content, b'%PDF-1.4 version1-bytes')
        self.assertEqual(ver_dl['Cache-Control'], 'private, no-store')
        self.assertTrue(AuditLog.objects.filter(user=self.user, action='download', document=fin_doc).exists())

        # HR user sees only the public document and receives 404 for Finance version file
        self._auth_as(self.other_user)
        hr_summary = self.client.get(reverse('api_v1_dashboard_summary'))
        self.assertEqual(hr_summary.status_code, status.HTTP_200_OK)
        self.assertEqual(hr_summary.json()['counts']['accessibleDocuments'], 1)
        self.assertEqual(hr_summary.json()['counts']['departmentDocuments'], 0)
        self.assertEqual(
            self.client.get(reverse('api_v1_document_version_file', args=[fin_doc.pk, v1.pk])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_upload_and_patch_version_file_serves_exact_v1_bytes(self):
        self._auth_as(self.user)
        v1_bytes = b'%PDF-1.4\n% Regression V1 Distinct Payload\n%%EOF\n'
        v2_bytes = b'%PDF-1.4\n% Regression V2 Distinct Payload\n%%EOF\n'

        upload_resp = self.client.post(
            reverse('api_v1_document_upload'),
            {
                'title': 'Versioned Contract',
                'confidentiality': 'internal',
                'file': SimpleUploadedFile('contract_v1.pdf', v1_bytes, content_type='application/pdf'),
            },
            format='multipart',
        )
        self.assertEqual(upload_resp.status_code, status.HTTP_201_CREATED)
        doc_id = upload_resp.json()['id']

        patch_resp = self.client.patch(
            reverse('api_v1_document_detail', args=[doc_id]),
            {
                'title': 'Versioned Contract',
                'versionNote': 'Updated to v2',
                'file': SimpleUploadedFile('contract_v2.pdf', v2_bytes, content_type='application/pdf'),
            },
            format='multipart',
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        versions = patch_resp.json()['versions']
        self.assertEqual(len(versions), 1)
        v1_id = versions[0]['id']

        v1_resp = self.client.get(f"{reverse('api_v1_document_version_file', args=[doc_id, v1_id])}?download=1")
        self.assertEqual(v1_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(v1_resp.content, v1_bytes)
        self.assertNotEqual(v1_resp.content, v2_bytes)

        v2_resp = self.client.get(f"{reverse('api_v1_document_file', args=[doc_id])}?download=1")
        self.assertEqual(v2_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(v2_resp.content, v2_bytes)


class ApiV1PersonalSignaturesAndStampsTests(APITestCase):
    """Verify personal signature CRUD, CEO/Admin stamp RBAC, and stamped PDF generation."""

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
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

        self.employee = auth_service.create_user_account(
            username='emp_sig',
            password='Password123!',
            role='user',
            department=self.dept_fin,
        )
        self.editor = auth_service.create_user_account(
            username='editor_sig',
            password='Password123!',
            role='editor',
            department=self.dept_fin,
        )
        self.manager = auth_service.create_user_account(
            username='mgr_sig',
            password='Password123!',
            role='manager',
            department=self.dept_fin,
        )
        self.ceo = auth_service.create_user_account(
            username='ceo_sig',
            password='Password123!',
            role='ceo',
        )
        self.admin = auth_service.create_user_account(
            username='admin_sig',
            password='Password123!',
            role='admin',
        )

    def _auth_as(self, user):
        from rest_framework_simplejwt.tokens import RefreshToken

        token = str(RefreshToken.for_user(user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_personal_signature_crud_image_validation_and_owner_isolation(self):
        self._auth_as(self.employee)
        png_bytes = _make_png_bytes((15, 23, 42))

        # Disguised non-image rejected
        bad_create = self.client.post(
            reverse('api_v1_personal_signature_list'),
            {
                'name': 'Bad Sig',
                'image': SimpleUploadedFile('bad.png', b'not-a-png', content_type='image/png'),
            },
            format='multipart',
        )
        self.assertEqual(bad_create.status_code, status.HTTP_400_BAD_REQUEST)

        # Create via multipart image
        create_resp = self.client.post(
            reverse('api_v1_personal_signature_list'),
            {
                'name': 'Primary Hand Sig',
                'title': 'Accountant',
                'isDefault': True,
                'image': SimpleUploadedFile('sig.png', png_bytes, content_type='image/png'),
            },
            format='multipart',
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        sig_id = create_resp.json()['id']
        self.assertTrue(create_resp.json()['isDefault'])

        # Create second via base64 signatureDataUrl and mark as default
        b64_png = base64.b64encode(_make_png_bytes((16, 185, 129))).decode('ascii')
        second_resp = self.client.post(
            reverse('api_v1_personal_signature_list'),
            {
                'name': 'Formal Sig',
                'title': 'Senior Accountant',
                'isDefault': True,
                'signatureDataUrl': f'data:image/png;base64,{b64_png}',
            },
            format='json',
        )
        self.assertEqual(second_resp.status_code, status.HTTP_201_CREATED)
        second_id = second_resp.json()['id']
        self.assertFalse(PersonalSignature.objects.get(pk=sig_id).is_default)

        # Image endpoint decrypts and serves PNG
        img_resp = self.client.get(reverse('api_v1_personal_signature_image', args=[sig_id]))
        self.assertEqual(img_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(img_resp.content, png_bytes)
        self.assertEqual(img_resp['Cache-Control'], 'private, no-store')

        # PATCH and DELETE work for owner
        patch_resp = self.client.patch(
            reverse('api_v1_personal_signature_detail', args=[sig_id]),
            {'name': 'Updated Hand Sig', 'isDefault': True},
            format='json',
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_resp.json()['name'], 'Updated Hand Sig')
        self.assertFalse(PersonalSignature.objects.get(pk=second_id).is_default)

        # Another user cannot read/update/delete or download image
        self._auth_as(self.manager)
        self.assertEqual(
            self.client.get(reverse('api_v1_personal_signature_detail', args=[sig_id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.get(reverse('api_v1_personal_signature_image', args=[sig_id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        self._auth_as(self.employee)
        self.assertEqual(
            self.client.delete(reverse('api_v1_personal_signature_detail', args=[second_id])).status_code,
            status.HTTP_200_OK,
        )
        self.assertFalse(PersonalSignature.objects.filter(pk=second_id).exists())

    def test_organization_stamps_rbac_validation_and_signing_pdf_integration(self):
        stamp_png = _make_png_bytes((220, 38, 38), size=(40, 40))

        # Employee, Editor, and Manager are denied (403)
        for non_priv in (self.employee, self.editor, self.manager):
            self._auth_as(non_priv)
            self.assertEqual(self.client.get(reverse('api_v1_stamp_list')).status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(
                self.client.post(
                    reverse('api_v1_stamp_list'),
                    {
                        'name': 'Unauthorized Stamp',
                        'stampType': 'company',
                        'image': SimpleUploadedFile('stamp.png', stamp_png, content_type='image/png'),
                    },
                    format='multipart',
                ).status_code,
                status.HTTP_403_FORBIDDEN,
            )

        # Admin can create department stamp; invalid image or invalid type/department combo fails 400
        self._auth_as(self.admin)
        bad_img = self.client.post(
            reverse('api_v1_stamp_list'),
            {
                'name': 'Bad Image Stamp',
                'stampType': 'company',
                'image': SimpleUploadedFile('bad.png', b'not-png', content_type='image/png'),
            },
            format='multipart',
        )
        self.assertEqual(bad_img.status_code, status.HTTP_400_BAD_REQUEST)

        bad_combo = self.client.post(
            reverse('api_v1_stamp_list'),
            {
                'name': 'Missing Dept',
                'stampType': 'department',
                'image': SimpleUploadedFile('dept.png', stamp_png, content_type='image/png'),
            },
            format='multipart',
        )
        self.assertEqual(bad_combo.status_code, status.HTTP_400_BAD_REQUEST)

        fin_stamp_resp = self.client.post(
            reverse('api_v1_stamp_list'),
            {
                'name': 'Finance Official Seal',
                'stampType': 'department',
                'department': self.dept_fin.pk,
                'image': SimpleUploadedFile('fin_seal.png', stamp_png, content_type='image/png'),
            },
            format='multipart',
        )
        self.assertEqual(fin_stamp_resp.status_code, status.HTTP_201_CREATED)
        fin_stamp_id = fin_stamp_resp.json()['id']

        hr_stamp_resp = self.client.post(
            reverse('api_v1_stamp_list'),
            {
                'name': 'HR Official Seal',
                'stampType': 'department',
                'department': self.dept_hr.pk,
                'image': SimpleUploadedFile('hr_seal.png', stamp_png, content_type='image/png'),
            },
            format='multipart',
        )
        self.assertEqual(hr_stamp_resp.status_code, status.HTTP_201_CREATED)
        hr_stamp_id = hr_stamp_resp.json()['id']

        # CEO can preview circular extraction without creating a DB record, then create company stamp
        self._auth_as(self.employee)
        denied_preview = self.client.post(
            reverse('api_v1_stamp_preview'),
            {'image': SimpleUploadedFile('denied.png', stamp_png, content_type='image/png')},
            format='multipart',
        )
        self.assertEqual(denied_preview.status_code, status.HTTP_403_FORBIDDEN)

        self._auth_as(self.ceo)
        stamp_count_before = OrganizationStamp.objects.count()
        preview_resp = self.client.post(
            reverse('api_v1_stamp_preview'),
            {'image': SimpleUploadedFile('preview.png', stamp_png, content_type='image/png')},
            format='multipart',
        )
        self.assertEqual(preview_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(OrganizationStamp.objects.count(), stamp_count_before)
        preview_data = preview_resp.json()
        self.assertTrue(preview_data['previewDataUrl'].startswith('data:image/png;base64,'))
        self.assertEqual(preview_data['width'], preview_data['height'])
        decoded_preview = base64.b64decode(preview_data['previewDataUrl'].split(',', 1)[1])
        with Image.open(io.BytesIO(decoded_preview)) as preview_img:
            self.assertEqual(preview_img.getpixel((0, 0))[3], 0)
            self.assertGreater(
                preview_img.getpixel((preview_img.width // 2, preview_img.height // 2))[0],
                180,
            )

        blank_preview = self.client.post(
            reverse('api_v1_stamp_preview'),
            {
                'image': SimpleUploadedFile(
                    'blank.png',
                    _make_png_bytes((255, 255, 255), size=(64, 64)),
                    content_type='image/png',
                )
            },
            format='multipart',
        )
        self.assertEqual(blank_preview.status_code, status.HTTP_400_BAD_REQUEST)

        company_stamp_resp = self.client.post(
            reverse('api_v1_stamp_list'),
            {
                'name': 'Company Executive Seal',
                'stampType': 'company',
                'image': SimpleUploadedFile('co_seal.png', stamp_png, content_type='image/png'),
            },
            format='multipart',
        )
        self.assertEqual(company_stamp_resp.status_code, status.HTTP_201_CREATED)
        company_stamp_id = company_stamp_resp.json()['id']

        stamp_img = self.client.get(reverse('api_v1_stamp_image', args=[company_stamp_id]))
        self.assertEqual(stamp_img.status_code, status.HTTP_200_OK)
        with Image.open(io.BytesIO(stamp_img.content)) as processed_stamp:
            self.assertEqual(processed_stamp.format, 'PNG')
            self.assertEqual(processed_stamp.mode, 'RGBA')
            self.assertEqual(processed_stamp.width, processed_stamp.height)
            self.assertEqual(processed_stamp.getpixel((0, 0))[3], 0)
            center_px = processed_stamp.getpixel((processed_stamp.width // 2, processed_stamp.height // 2))
            self.assertGreater(center_px[3], 200)
            self.assertGreater(center_px[0], 180)

        # CEO creates a personal signature and signs a Finance document
        ceo_sig_resp = self.client.post(
            reverse('api_v1_personal_signature_list'),
            {
                'name': 'CEO Official Signature',
                'title': 'Chief Executive Officer',
                'isDefault': True,
                'image': SimpleUploadedFile('ceo_sig.png', _make_png_bytes((30, 64, 175)), content_type='image/png'),
            },
            format='multipart',
        )
        self.assertEqual(ceo_sig_resp.status_code, status.HTTP_201_CREATED)
        ceo_personal_sig_id = ceo_sig_resp.json()['id']

        doc = Document.objects.create(
            title='Annual Financial Report',
            file=SimpleUploadedFile('report.pdf', _make_minimal_pdf_bytes(), content_type='application/pdf'),
            status='review',
            confidentiality='internal',
            department=self.dept_fin,
            uploaded_by=self.employee,
            file_size=200,
        )
        sig_req = SignatureRequest.objects.create(
            document=doc,
            requester=self.employee,
            assigned_to=self.ceo,
        )

        # Applying stamp without a signature fails 400
        missing_sig = self.client.post(
            reverse('api_v1_signature_sign', args=[sig_req.pk]),
            {'stampId': fin_stamp_id},
            format='json',
        )
        self.assertEqual(missing_sig.status_code, status.HTTP_400_BAD_REQUEST)

        # Applying HR department stamp to Finance document fails 400 (Space Scope mismatch)
        mismatch_stamp = self.client.post(
            reverse('api_v1_signature_sign', args=[sig_req.pk]),
            {'personalSignatureId': ceo_personal_sig_id, 'stampId': hr_stamp_id},
            format='json',
        )
        self.assertEqual(mismatch_stamp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(mismatch_stamp.json()['error']['code'], 'stamp_department_mismatch')

        # Applying CEO personal signature + matching Finance department stamp succeeds
        ok_sign = self.client.post(
            reverse('api_v1_signature_sign', args=[sig_req.pk]),
            {'personalSignatureId': ceo_personal_sig_id, 'stampId': fin_stamp_id},
            format='json',
        )
        self.assertEqual(ok_sign.status_code, status.HTTP_200_OK)
        sig_payload = ok_sign.json()['signature']
        self.assertEqual(sig_payload['signatureType'], 'personal')
        self.assertEqual(sig_payload['personalSignatureId'], ceo_personal_sig_id)
        self.assertEqual(sig_payload['stampId'], fin_stamp_id)
        self.assertEqual(sig_payload['stampType'], 'department')
        cert_id = sig_payload['certificateId']

        # Stamped Certificate PDF endpoint enforces Space Scope and returns valid multi-page PDF
        self._auth_as(self.manager)
        # Manager in FIN can view FIN internal doc; let's check an HR employee cannot
        hr_user = auth_service.create_user_account(
            username='hr_viewer',
            password='Password123!',
            role='user',
            department=self.dept_hr,
        )
        self._auth_as(hr_user)
        self.assertEqual(
            self.client.get(reverse('api_v1_signature_certificate_pdf', args=[cert_id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # Permitted Finance uploader downloads stamped Certificate PDF
        self._auth_as(self.employee)
        pdf_resp = self.client.get(reverse('api_v1_signature_certificate_pdf', args=[cert_id]))
        self.assertEqual(pdf_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(pdf_resp['Content-Type'], 'application/pdf')
        self.assertEqual(pdf_resp['Cache-Control'], 'private, no-store')
        self.assertTrue(pdf_resp.content.startswith(b'%PDF-'))

        reader = PdfReader(io.BytesIO(pdf_resp.content))
        self.assertGreaterEqual(len(reader.pages), 2)
        cert_text = reader.pages[-1].extract_text() or ''
        self.assertIn('CERTIFICATE OF DIGITAL SIGNATURE', cert_text)
        self.assertIn('OFFICIAL STAMP', cert_text)
        self.assertIn('Finance Official Seal', cert_text)
        self.assertTrue(OrganizationStamp.objects.filter(pk=company_stamp_id).exists())


class ApiV1SchemaAndDocsTests(APITestCase):
    """Verify OpenAPI schema, Swagger UI, and Redoc availability rules."""

    def test_schema_and_docs_disabled_when_debug_is_false(self):
        with override_settings(DEBUG=False):
            self.assertEqual(self.client.get(reverse('api_v1_schema')).status_code, status.HTTP_404_NOT_FOUND)
            self.assertEqual(self.client.get(reverse('api_v1_docs')).status_code, status.HTTP_404_NOT_FOUND)
            self.assertEqual(self.client.get(reverse('api_v1_redoc')).status_code, status.HTTP_404_NOT_FOUND)

    def test_schema_and_docs_render_when_debug_is_true(self):
        with override_settings(DEBUG=True):
            schema_resp = self.client.get(reverse('api_v1_schema'), HTTP_ACCEPT='application/json')
            self.assertEqual(schema_resp.status_code, status.HTTP_200_OK)
            schema_data = schema_resp.json()
            self.assertIn('paths', schema_data)
            self.assertIn('/api/v1/auth/login/', schema_data['paths'])
            self.assertIn('/api/v1/documents/', schema_data['paths'])

            docs_resp = self.client.get(reverse('api_v1_docs'))
            self.assertEqual(docs_resp.status_code, status.HTTP_200_OK)
            self.assertIn('swagger-ui', docs_resp.content.decode('utf-8').lower())

            redoc_resp = self.client.get(reverse('api_v1_redoc'))
            self.assertEqual(redoc_resp.status_code, status.HTTP_200_OK)
