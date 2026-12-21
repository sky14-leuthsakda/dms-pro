from django.test import TestCase, Client
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.utils import timezone
from datetime import timedelta
from .models import Document, Category, Tag, DocumentFavorite, DocumentShare
from . import selectors
from .services import document_service, share_service


class DMSTestCase(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(
            username='testuser',
            password='password123',
            email='test@example.com',
            is_staff=True
        )
        self.category = Category.objects.create(
            name='ການເງິນ (Finance)',
            description='ເອກະສານການເງິນ ແລະ ບັນຊີ',
            icon='bi-cash-stack',
            color='#10b981'
        )
        self.tag = Tag.objects.create(name='ດ່ວນ', color='#ef4444')

        # Dummy text file for upload
        dummy_file = SimpleUploadedFile("test_document.txt", b"Hello DMS Pro content", content_type="text/plain")
        self.document = Document.objects.create(
            title='ບົດລາຍງານປະຈຳໄຕມາດ',
            description='ລາຍລະອຽດການເງິນ',
            file=dummy_file,
            category=self.category,
            status='approved',
            confidentiality='internal',
            uploaded_by=self.user,
            file_size=22
        )
        self.document.tags.add(self.tag)

    def test_document_attributes(self):
        self.assertEqual(self.document.title, 'ບົດລາຍງານປະຈຳໄຕມາດ')
        self.assertEqual(self.document.category.name, 'ການເງິນ (Finance)')
        self.assertEqual(self.document.tags.count(), 1)
        self.assertIn('B', self.document.human_file_size())
        self.assertFalse(self.document.is_deleted)

    def test_selectors_and_services_lifecycle(self):
        # Test document selectors
        doc = selectors.get_document_by_id(self.document.id)
        self.assertIsNotNone(doc)
        self.assertEqual(doc.id, self.document.id)

        # Test toggle favorite service
        favorited, count = document_service.toggle_document_favorite(self.document, self.user)
        self.assertTrue(favorited)
        self.assertEqual(count, 1)

        fav_ids = selectors.get_user_favorite_ids(self.user)
        self.assertIn(self.document.id, fav_ids)

        # Test soft delete service
        document_service.soft_delete_document(self.document, self.user)
        self.assertTrue(self.document.is_deleted)

        trash_docs = selectors.get_trash_documents(self.user)
        self.assertEqual(trash_docs.count(), 1)

        # Test restore service
        document_service.restore_document(self.document, self.user)
        self.assertFalse(self.document.is_deleted)

    def test_document_share_service(self):
        share = share_service.create_share_link(
            document=self.document,
            user=self.user,
            allow_download=True,
            expires_in_days=7
        )
        self.assertTrue(share.is_valid())
        fetched_share = selectors.get_share_by_token(share.token)
        self.assertIsNotNone(fetched_share)
        self.assertEqual(fetched_share.token, share.token)

    def test_views_authenticated(self):
        self.client.login(username='testuser', password='password123')
        
        # Test document list
        response = self.client.get('/')
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'ບົດລາຍງານປະຈຳໄຕມາດ')

        # Test dashboard
        response = self.client.get('/dashboard/')
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'ພາບລວມ ແລະ ສະຖິຕິ')

        # Test categories
        response = self.client.get('/categories/')
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'ການເງິນ (Finance)')

        # Test tags
        response = self.client.get('/tags/')
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'ດ່ວນ')

        # Test detail
        response = self.client.get(f'/detail/{self.document.id}/')
        self.assertEqual(response.status_code, 200)

        # Test trash
        response = self.client.get('/trash/')
        self.assertEqual(response.status_code, 200)

    def test_dashboard_metrics_api_returns_live_metrics(self):
        self.client.login(username='testuser', password='password123')
        response = self.client.get(reverse('dashboard_metrics_api'))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Cache-Control'], 'no-store')
        metrics = response.json()
        self.assertEqual(metrics['total_documents'], 1)
        self.assertEqual(metrics['monthly_data'][-1], 1)
        self.assertEqual(len(metrics['monthly_labels']), 6)
        self.assertEqual(len(set(metrics['monthly_labels'])), 6)
        self.assertEqual(metrics['recent_documents'][0]['title'], self.document.title)

    def test_dashboard_metrics_exclude_soft_deleted_documents(self):
        self.client.login(username='testuser', password='password123')
        self.document.is_deleted = True
        self.document.save(update_fields=['is_deleted'])

        response = self.client.get(reverse('dashboard_metrics_api'))

        self.assertEqual(response.status_code, 200)
        metrics = response.json()
        self.assertEqual(metrics['total_documents'], 0)
        self.assertEqual(metrics['monthly_data'][-1], 0)
        self.assertEqual(metrics['file_type_data'], [])
        self.assertEqual(metrics['recent_documents'], [])

    def test_dashboard_and_metrics_api_require_dashboard_role(self):
        regular_user = User.objects.create_user(
            username='regular_dashboard_user',
            password='password123',
        )
        client = Client()
        client.force_login(regular_user)

        self.assertEqual(client.get(reverse('dashboard')).status_code, 403)
        self.assertEqual(client.get(reverse('dashboard_metrics_api')).status_code, 403)

    def test_dashboard_metrics_api_rejects_anonymous_requests(self):
        response = self.client.get(reverse('dashboard_metrics_api'))

        self.assertEqual(response.status_code, 401)
        self.assertIn('error', response.json())

    def test_dashboard_layout_omits_clock_calendar_and_uses_equal_chart_cards(self):
        self.client.force_login(self.user)
        response = self.client.get(reverse('dashboard'))
        content = response.content.decode()

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, f'ສະບາຍດີ, {self.user.username}')
        self.assertEqual(content.count('class="col-12 col-xl-6"'), 4)
        self.assertNotContains(response, 'vientianeDate')
        self.assertNotContains(response, 'calendarDays')
        self.assertNotContains(response, 'themeToggleBtn')

    def test_document_list_navigation_and_identifier_layout(self):
        self.client.login(username='testuser', password='password123')
        response = self.client.get('/')

        self.assertContains(
            response,
            f'<td class="document-id-cell">{self.document.id}</td>',
            html=True,
        )
        self.assertNotContains(response, f'ລະຫັດ #{self.document.id}')
        self.assertContains(response, 'ຄົ້ນຫາເອກະສານ...')
        self.assertContains(response, 'ລະບົບຍັງບໍ່ມີການແຈ້ງເຕືອນ')
        self.assertContains(response, 'ເລືອກພາສາ')
        self.assertContains(response, 'id="sidebarCollapseBtn"')
        self.assertEqual(response.content.decode().count('href="/profile/"'), 1)
        self.assertEqual(response.content.decode().count('href="/logout/"'), 1)


class SpaceScopeAndSecurityPolicyTests(TestCase):
    """Verify Department Space isolation, confidentiality rules, and RBAC guardrails."""

    def setUp(self):
        from accounts.models import Department
        from accounts.services import auth_service
        from signatures.models import SignatureRequest

        self.SignatureRequest = SignatureRequest
        self.dept_finance = Department.objects.create(name='Finance', code='FIN')
        self.dept_hr = Department.objects.create(name='Human Resources', code='HR')

        self.fin_employee = auth_service.create_user_account(
            username='fin_emp',
            password='Password123!',
            role='user',
            department=self.dept_finance,
        )
        self.fin_manager = auth_service.create_user_account(
            username='fin_mgr',
            password='Password123!',
            role='manager',
            department=self.dept_finance,
        )
        self.hr_employee = auth_service.create_user_account(
            username='hr_emp',
            password='Password123!',
            role='user',
            department=self.dept_hr,
        )
        self.ceo_user = auth_service.create_user_account(
            username='ceo_exec',
            password='Password123!',
            role='ceo',
        )

        self.fin_internal_doc = Document.objects.create(
            title='Finance Internal Policy',
            file=SimpleUploadedFile('fin_internal.txt', b'Finance internal', content_type='text/plain'),
            status='approved',
            confidentiality='internal',
            department=self.dept_finance,
            uploaded_by=self.fin_manager,
            file_size=16,
        )
        self.fin_confidential_doc = Document.objects.create(
            title='Finance Confidential Payroll',
            file=SimpleUploadedFile('fin_conf.txt', b'Finance confidential', content_type='text/plain'),
            status='approved',
            confidentiality='confidential',
            department=self.dept_finance,
            uploaded_by=self.fin_manager,
            file_size=20,
        )
        self.fin_restricted_doc = Document.objects.create(
            title='Finance Restricted Audit',
            file=SimpleUploadedFile('fin_rest.txt', b'Finance restricted', content_type='text/plain'),
            status='approved',
            confidentiality='restricted',
            department=self.dept_finance,
            uploaded_by=self.ceo_user,
            file_size=18,
        )
        self.org_public_doc = Document.objects.create(
            title='Company Handbook',
            file=SimpleUploadedFile('handbook.txt', b'Org public', content_type='text/plain'),
            status='approved',
            confidentiality='public',
            uploaded_by=self.ceo_user,
            file_size=10,
        )

    def test_department_and_confidentiality_visibility_rules(self):
        # Finance employee sees public + Finance internal, but NOT Finance confidential/restricted
        fin_emp_docs = selectors.filter_documents(self.fin_employee)
        self.assertIn(self.org_public_doc, fin_emp_docs)
        self.assertIn(self.fin_internal_doc, fin_emp_docs)
        self.assertNotIn(self.fin_confidential_doc, fin_emp_docs)
        self.assertNotIn(self.fin_restricted_doc, fin_emp_docs)

        # HR employee sees public ONLY, not Finance internal/confidential/restricted
        hr_emp_docs = selectors.filter_documents(self.hr_employee)
        self.assertIn(self.org_public_doc, hr_emp_docs)
        self.assertNotIn(self.fin_internal_doc, hr_emp_docs)
        self.assertNotIn(self.fin_confidential_doc, hr_emp_docs)
        self.assertNotIn(self.fin_restricted_doc, hr_emp_docs)

        # Finance manager sees Finance confidential too, but not CEO's restricted doc
        fin_mgr_docs = selectors.filter_documents(self.fin_manager)
        self.assertIn(self.fin_confidential_doc, fin_mgr_docs)
        self.assertNotIn(self.fin_restricted_doc, fin_mgr_docs)

        # CEO sees all documents across spaces
        ceo_docs = selectors.filter_documents(self.ceo_user)
        self.assertIn(self.fin_internal_doc, ceo_docs)
        self.assertIn(self.fin_confidential_doc, ceo_docs)
        self.assertIn(self.fin_restricted_doc, ceo_docs)

    def test_assigned_signer_can_view_restricted_document(self):
        self.SignatureRequest.objects.create(
            document=self.fin_restricted_doc,
            requester=self.ceo_user,
            assigned_to=self.hr_employee,
        )
        hr_client = Client()
        hr_client.force_login(self.hr_employee)
        self.assertEqual(
            hr_client.get(reverse('document_detail', args=[self.fin_restricted_doc.pk])).status_code,
            200,
        )

    def test_cross_department_detail_and_file_serve_return_404(self):
        hr_client = Client()
        hr_client.force_login(self.hr_employee)
        self.assertEqual(
            hr_client.get(reverse('document_detail', args=[self.fin_internal_doc.pk])).status_code,
            404,
        )
        self.assertEqual(
            hr_client.get(reverse('document_serve', args=[self.fin_confidential_doc.pk])).status_code,
            404,
        )

    def test_audit_log_views_require_admin_manager_or_ceo_role(self):
        emp_client = Client()
        emp_client.force_login(self.fin_employee)
        self.assertEqual(emp_client.get(reverse('audit_log_list')).status_code, 403)
        self.assertEqual(emp_client.get(reverse('audit_log_export_csv')).status_code, 403)

        ceo_client = Client()
        ceo_client.force_login(self.ceo_user)
        self.assertEqual(ceo_client.get(reverse('audit_log_list')).status_code, 200)
        self.assertEqual(ceo_client.get(reverse('audit_log_export_csv')).status_code, 200)

    def test_share_link_creation_requires_permission_and_blocks_restricted(self):
        emp_client = Client()
        emp_client.force_login(self.fin_employee)
        self.assertEqual(
            emp_client.post(reverse('document_share_create', args=[self.fin_internal_doc.pk])).status_code,
            403,
        )

        ceo_client = Client()
        ceo_client.force_login(self.ceo_user)
        self.assertEqual(
            ceo_client.post(reverse('document_share_create', args=[self.fin_restricted_doc.pk])).status_code,
            403,
        )
        self.assertEqual(
            ceo_client.post(reverse('document_share_create', args=[self.fin_internal_doc.pk])).status_code,
            302,
        )


class Milestone1SecurityHardeningTests(TestCase):
    """Verify Milestone 1 production checks, upload validation, header sanitization, and IP anti-spoofing."""

    def test_validate_production_settings_fail_fast(self):
        from django.conf import settings as django_settings
        from django.core.exceptions import ImproperlyConfigured
        from core.settings import INSECURE_SECRET_KEY, validate_production_settings

        with self.assertRaises(ImproperlyConfigured):
            validate_production_settings(False, INSECURE_SECRET_KEY, ['dms.example.com'])

        with self.assertRaises(ImproperlyConfigured):
            validate_production_settings(False, 'django-insecure-custom', ['dms.example.com'])

        with self.assertRaises(ImproperlyConfigured):
            validate_production_settings(False, '', ['dms.example.com'])

        with self.assertRaises(ImproperlyConfigured):
            validate_production_settings(False, 'a-very-strong-production-secret-key-2026', ['*'])

        with self.assertRaises(ImproperlyConfigured):
            validate_production_settings(False, 'a-very-strong-production-secret-key-2026', [])

        # Valid production config and DEBUG=True should not raise
        validate_production_settings(False, 'a-very-strong-production-secret-key-2026', ['dms.example.com'])
        validate_production_settings(True, INSECURE_SECRET_KEY, ['*'])

        # DRF throttling defaults are configured
        self.assertIn('rest_framework.throttling.AnonRateThrottle', django_settings.REST_FRAMEWORK['DEFAULT_THROTTLE_CLASSES'])
        self.assertIn('rest_framework.throttling.UserRateThrottle', django_settings.REST_FRAMEWORK['DEFAULT_THROTTLE_CLASSES'])
        self.assertIn('rest_framework.throttling.ScopedRateThrottle', django_settings.REST_FRAMEWORK['DEFAULT_THROTTLE_CLASSES'])
        self.assertEqual(django_settings.REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']['auth'], '20/minute')
        self.assertEqual(django_settings.REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']['password_reset'], '10/minute')

    def test_magic_bytes_and_image_verification_reject_disguised_uploads(self):
        from io import BytesIO
        from django.core.exceptions import ValidationError
        from PIL import Image
        from accounts.forms import ProfileImageForm
        from .forms import DocumentForm
        from .validators import validate_file_magic_bytes, validate_image_file

        # Disguised PDF rejected and stream rewound
        disguised_pdf = SimpleUploadedFile('evil.pdf', b'MZ\x90\x00not-a-pdf', content_type='application/pdf')
        with self.assertRaises(ValidationError):
            validate_file_magic_bytes(disguised_pdf)
        self.assertEqual(disguised_pdf.tell(), 0)

        form_pdf = DocumentForm(
            data={'title': 'Fake PDF', 'status': 'approved', 'confidentiality': 'internal'},
            files={'file': SimpleUploadedFile('fake.pdf', b'<html>alert(1)</html>', content_type='application/pdf')},
        )
        self.assertFalse(form_pdf.is_valid())
        self.assertIn('file', form_pdf.errors)

        # Valid PDF accepted and stream rewound
        valid_pdf = SimpleUploadedFile('valid.pdf', b'%PDF-1.4 sample content', content_type='application/pdf')
        validate_file_magic_bytes(valid_pdf)
        self.assertEqual(valid_pdf.tell(), 0)
        form_valid_pdf = DocumentForm(
            data={'title': 'Valid PDF', 'status': 'approved', 'confidentiality': 'internal'},
            files={'file': SimpleUploadedFile('valid.pdf', b'%PDF-1.4 sample', content_type='application/pdf')},
        )
        self.assertTrue(form_valid_pdf.is_valid(), form_valid_pdf.errors)

        # Disguised .jpg and corrupt .png (valid magic header, broken body) rejected
        disguised_jpg = SimpleUploadedFile('fake.jpg', b'#!/bin/sh\necho pwn', content_type='image/jpeg')
        with self.assertRaises(ValidationError):
            validate_file_magic_bytes(disguised_jpg)

        corrupt_png = SimpleUploadedFile('broken.png', b'\x89PNG\r\n\x1a\ncorrupted-body', content_type='image/png')
        with self.assertRaises(ValidationError):
            validate_file_magic_bytes(corrupt_png)

        # Valid PNG and ProfileImageForm validation (rejects GIF / non-allowed format)
        png_buf = BytesIO()
        Image.new('RGB', (16, 16), color='blue').save(png_buf, format='PNG')
        valid_png = SimpleUploadedFile('avatar.png', png_buf.getvalue(), content_type='image/png')
        validate_image_file(valid_png)
        self.assertEqual(valid_png.tell(), 0)

        gif_buf = BytesIO()
        Image.new('RGB', (8, 8), color='red').save(gif_buf, format='GIF')
        avatar_form = ProfileImageForm(
            data={},
            files={'avatar': SimpleUploadedFile('avatar.gif', gif_buf.getvalue(), content_type='image/gif')},
        )
        self.assertFalse(avatar_form.is_valid())
        self.assertIn('avatar', avatar_form.errors)

    def test_sanitize_download_filename_and_response_header(self):
        from tempfile import TemporaryDirectory
        from cryptography.fernet import Fernet
        from django.test import override_settings
        from .validators import sanitize_download_filename

        self.assertEqual(
            sanitize_download_filename('../../path/evil"\r\nX-Injected: true\x00.pdf'),
            'evilX-Injected: true.pdf',
        )
        self.assertEqual(sanitize_download_filename('C:\\temp\\report  final.pdf'), 'report final.pdf')
        self.assertEqual(sanitize_download_filename('\r\n"\x00'), 'download')
        self.assertEqual(sanitize_download_filename(None), 'download')

        user = User.objects.create_user(username='header_user', password='Password123!')
        with TemporaryDirectory() as media_root:
            with override_settings(
                MEDIA_ROOT=media_root,
                FILE_ENCRYPTION_KEY=Fernet.generate_key().decode(),
            ):
                doc = Document.objects.create(
                    title='Header Test',
                    file=SimpleUploadedFile('safe.pdf', b'%PDF-1.4 content', content_type='application/pdf'),
                    status='approved',
                    confidentiality='internal',
                    uploaded_by=user,
                    file_size=16,
                )
                from unittest.mock import patch

                client = Client()
                client.force_login(user)
                with patch.object(Document, 'filename', return_value='../../evil"\r\nX-Injected: 1.pdf'):
                    resp = client.get(reverse('document_serve', args=[doc.pk]) + '?download=1')
                self.assertEqual(resp.status_code, 200)
                self.assertNotIn('\r', resp['Content-Disposition'])
                self.assertNotIn('\n', resp['Content-Disposition'])
                self.assertEqual(resp['Content-Disposition'], 'attachment; filename="evilX-Injected: 1.pdf"')

    def test_get_client_ip_and_audit_log_anti_spoofing(self):
        from django.test import RequestFactory, override_settings
        from services.audit_service import get_client_ip, log_enterprise_action
        from .models import AuditLog

        rf = RequestFactory()
        user = User.objects.create_user(username='ip_user', password='Password123!')

        # Untrusted REMOTE_ADDR must ignore X-Forwarded-For spoofing
        with override_settings(TRUSTED_PROXY_IPS=['10.0.0.1']):
            spoofed_req = rf.get(
                '/',
                REMOTE_ADDR='203.0.113.99',
                HTTP_X_FORWARDED_FOR='1.2.3.4, 5.6.7.8',
            )
            self.assertEqual(get_client_ip(spoofed_req), '203.0.113.99')
            log_entry = log_enterprise_action(user, 'login', request=spoofed_req, description='spoof test')
            self.assertEqual(log_entry.ip_address, '203.0.113.99')

            # Trusted proxy uses leftmost valid IP from X-Forwarded-For
            proxied_req = rf.get(
                '/',
                REMOTE_ADDR='10.0.0.1',
                HTTP_X_FORWARDED_FOR='198.51.100.42, 10.0.0.1',
            )
            self.assertEqual(get_client_ip(proxied_req), '198.51.100.42')
            proxied_log = log_enterprise_action(user, 'login', request=proxied_req, description='proxy test')
            self.assertEqual(proxied_log.ip_address, '198.51.100.42')

            # Trusted proxy with invalid X-Forwarded-For falls back to REMOTE_ADDR
            bad_xff_req = rf.get(
                '/',
                REMOTE_ADDR='10.0.0.1',
                HTTP_X_FORWARDED_FOR='not-an-ip, 198.51.100.42',
            )
            self.assertEqual(get_client_ip(bad_xff_req), '10.0.0.1')
            self.assertEqual(AuditLog.objects.filter(user=user).count(), 2)

    def test_document_restore_enforces_space_scope(self):
        from accounts.models import Department
        from accounts.services import auth_service

        dept_a = Department.objects.create(name='Dept A', code='DA')
        dept_b = Department.objects.create(name='Dept B', code='DB')
        mgr_a = auth_service.create_user_account(username='mgr_a_rest', password='Password123!', role='manager', department=dept_a)
        mgr_b = auth_service.create_user_account(username='mgr_b_rest', password='Password123!', role='manager', department=dept_b)

        doc_a = Document.objects.create(
            title='Dept A Trash Doc',
            file=SimpleUploadedFile('a.pdf', b'%PDF-1.4 a', content_type='application/pdf'),
            status='approved',
            confidentiality='internal',
            department=dept_a,
            uploaded_by=mgr_a,
            is_deleted=True,
            deleted_at=timezone.now(),
            file_size=10,
        )

        client_b = Client()
        client_b.force_login(mgr_b)
        self.assertEqual(client_b.get(reverse('document_restore', args=[doc_a.pk])).status_code, 404)
        doc_a.refresh_from_db()
        self.assertTrue(doc_a.is_deleted)

    def test_update_document_archives_v1_bytes_in_document_version(self):
        from tempfile import TemporaryDirectory
        from cryptography.fernet import Fernet
        from django.test import override_settings
        from .forms import DocumentForm
        from .services import version_service

        user = User.objects.create_user(username='ver_user', password='Password123!')
        v1_bytes = b'%PDF-1.4 version one payload'
        v2_bytes = b'%PDF-1.4 version two payload'

        with TemporaryDirectory() as media_root:
            with override_settings(
                MEDIA_ROOT=media_root,
                FILE_ENCRYPTION_KEY=Fernet.generate_key().decode(),
            ):
                doc = Document.objects.create(
                    title='Versioned Contract',
                    file=SimpleUploadedFile('contract.pdf', v1_bytes, content_type='application/pdf'),
                    status='approved',
                    confidentiality='internal',
                    uploaded_by=user,
                    file_size=len(v1_bytes),
                )

                new_upload = SimpleUploadedFile('contract.pdf', v2_bytes, content_type='application/pdf')
                form = DocumentForm(
                    data={
                        'title': 'Versioned Contract',
                        'status': 'approved',
                        'confidentiality': 'internal',
                    },
                    files={'file': new_upload},
                    instance=doc,
                )
                self.assertTrue(form.is_valid(), form.errors)

                updated = document_service.update_document(
                    document=doc,
                    form=form,
                    new_file=new_upload,
                    version_note='Updated to v2',
                    user=user,
                )

                updated.refresh_from_db()
                self.assertEqual(updated.file.read(), v2_bytes)
                self.assertEqual(updated.versions.count(), 1)
                v1_record = updated.versions.first()
                self.assertEqual(v1_record.version_number, 1)
                self.assertEqual(v1_record.file_size, len(v1_bytes))
                self.assertEqual(version_service.read_version_file_content(v1_record), v1_bytes)

    def test_validate_image_file_rejects_extension_vs_format_mismatch(self):
        from io import BytesIO
        from django.core.exceptions import ValidationError
        from PIL import Image
        from .validators import validate_image_file

        png_buf = BytesIO()
        Image.new('RGB', (12, 12), color='green').save(png_buf, format='PNG')
        mismatched = SimpleUploadedFile('png_as.jpg', png_buf.getvalue(), content_type='image/jpeg')

        with self.assertRaises(ValidationError):
            validate_image_file(mismatched)
        self.assertEqual(mismatched.tell(), 0)
