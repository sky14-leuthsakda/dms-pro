import base64
import io
import tempfile

from cryptography.fernet import Fernet
from django.contrib.auth.models import Group, User
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings
from PIL import Image
from pypdf import PdfReader
from rest_framework.test import APIRequestFactory, force_authenticate

from accounts.models import Department, UserProfile
from api.v1.signature_views import (
    CertificatePDFDownloadAPIView,
    OrganizationStampDetailAPIView,
    OrganizationStampImageAPIView,
    OrganizationStampListCreateAPIView,
    PersonalSignatureDetailAPIView,
    PersonalSignatureImageAPIView,
    PersonalSignatureListCreateAPIView,
    SignSignatureRequestAPIView,
)
from documents.models import Document
from services.pdf_service import stamp_signature_on_pdf

from . import policies as sig_policies
from . import selectors
from .models import DocumentSignature, OrganizationStamp, PersonalSignature, SavedSignature, SignatureRequest
from .services import signature_service


def _make_png_bytes(color=(37, 99, 235, 255), size=(20, 20)):
    buf = io.BytesIO()
    img = Image.new('RGBA', size, color)
    img.save(buf, format='PNG')
    return buf.getvalue()


def _make_png_data_url(color=(37, 99, 235, 255)):
    encoded = base64.b64encode(_make_png_bytes(color=color)).decode('ascii')
    return f'data:image/png;base64,{encoded}'


class SignaturesTestCase(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(
            username='signer_user',
            password='password123',
            email='signer@example.com'
        )
        import io
        from reportlab.pdfgen import canvas
        from reportlab.lib.pagesizes import letter
        buf = io.BytesIO()
        c = canvas.Canvas(buf, pagesize=letter)
        c.drawString(100, 700, "Official Test Contract")
        c.save()
        dummy_file = SimpleUploadedFile("contract.pdf", buf.getvalue(), content_type="application/pdf")
        self.document = Document.objects.create(
            title='ສັນຍາທົດສອບ',
            file=dummy_file,
            uploaded_by=self.user,
            status='review'
        )

    def test_save_user_signature_service(self):
        sig = signature_service.save_user_signature(
            user=self.user,
            signature_data='data:image/png;base64,sample',
            title='Managing Director'
        )
        self.assertEqual(sig.title, 'Managing Director')

        saved = selectors.get_user_saved_signature(self.user)
        self.assertIsNotNone(saved)
        self.assertEqual(saved.title, 'Managing Director')

    def test_execute_signature_service(self):
        doc_sig = signature_service.execute_document_signature(
            document=self.document,
            user=self.user,
            signature_data='data:image/png;base64,sigdata',
            signer_title='Director',
            signature_type='draw',
            notes='Approved'
        )
        self.assertIsNotNone(doc_sig.certificate_id)
        self.assertTrue(doc_sig.certificate_id.startswith('CERT-'))

        # Document status should transition from 'review' to 'approved'
        self.document.refresh_from_db()
        self.assertEqual(self.document.status, 'approved')

        # Selector lookup
        fetched = selectors.get_signature_by_certificate_id(doc_sig.certificate_id)
        self.assertIsNotNone(fetched)
        self.assertEqual(fetched.signer, self.user)

    def test_document_integrity_and_crypto(self):
        from services.crypto_service import (
            calculate_file_hash, verify_file_hash,
            generate_signature_manifest_seal, verify_signature_manifest_seal,
            generate_secure_token
        )

        # 1. Test hash calculation & seek safety
        import io
        stream = io.BytesIO(b"Confidential DMS Document")
        h1 = calculate_file_hash(stream)
        h2 = calculate_file_hash(stream)
        self.assertEqual(h1, h2)
        self.assertTrue(verify_file_hash(stream, h1))

        # 2. Test signature execution & anti-tamper check
        doc_sig = signature_service.execute_document_signature(
            document=self.document,
            user=self.user,
            signature_data='data:image/png;base64,sigdata',
            signer_title='Director'
        )
        self.assertTrue(doc_sig.is_document_intact())
        self.assertTrue(doc_sig.is_document_intact())  # Verify multiple times without stream exhaustion

        # 3. Test HMAC Seal
        seal = generate_signature_manifest_seal(
            doc_sig.certificate_id, doc_sig.document_hash,
            str(self.user.id), "2026-09-09T00:00:00"
        )
        self.assertTrue(verify_signature_manifest_seal(
            doc_sig.certificate_id, doc_sig.document_hash,
            str(self.user.id), "2026-09-09T00:00:00", seal
        ))
        self.assertFalse(verify_signature_manifest_seal(
            doc_sig.certificate_id, doc_sig.document_hash,
            str(self.user.id), "2026-09-09T00:00:00", "tampered-seal"
        ))

        # 4. Test secure token
        token = generate_secure_token(32)
        self.assertTrue(len(token) >= 32)

    def test_download_stamped_pdf(self):
        from django.urls import reverse
        doc_sig = signature_service.execute_document_signature(
            document=self.document,
            user=self.user,
            signature_data='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            signer_title='CEO'
        )
        url = reverse('download_stamped_pdf', args=[doc_sig.certificate_id])
        resp = self.client.get(url)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'application/pdf')
        self.assertIn(b'%PDF-', resp.content)


class PersonalSignatureAndStampTestCase(TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp_dir.cleanup)
        settings_override = override_settings(
            MEDIA_ROOT=self.temp_dir.name,
            FILE_ENCRYPTION_KEY=Fernet.generate_key().decode(),
        )
        settings_override.enable()
        self.addCleanup(settings_override.disable)

        self.factory = APIRequestFactory()

        self.dept_finance = Department.objects.create(name='Finance', code='FIN')
        self.dept_hr = Department.objects.create(name='Human Resources', code='HR')

        self.ceo_group, _ = Group.objects.get_or_create(name='CEO')
        self.manager_group, _ = Group.objects.get_or_create(name='Manager')
        self.editor_group, _ = Group.objects.get_or_create(name='Editor')

        self.admin_user = User.objects.create_user(
            username='admin_user',
            password='password123',
            email='admin@example.com',
            is_staff=True,
        )
        self.ceo_user = User.objects.create_user(
            username='ceo_user',
            password='password123',
            email='ceo@example.com',
        )
        self.ceo_user.groups.add(self.ceo_group)
        UserProfile.objects.create(user=self.ceo_user, department=self.dept_finance)

        self.manager_user = User.objects.create_user(
            username='manager_user',
            password='password123',
            email='manager@example.com',
        )
        self.manager_user.groups.add(self.manager_group)
        UserProfile.objects.create(user=self.manager_user, department=self.dept_finance)

        self.editor_user = User.objects.create_user(
            username='editor_user',
            password='password123',
            email='editor@example.com',
        )
        self.editor_user.groups.add(self.editor_group)

        self.employee_user = User.objects.create_user(
            username='employee_user',
            password='password123',
            email='employee@example.com',
        )
        UserProfile.objects.create(user=self.employee_user, department=self.dept_finance)

        from reportlab.lib.pagesizes import letter
        from reportlab.pdfgen import canvas

        pdf_buf = io.BytesIO()
        c = canvas.Canvas(pdf_buf, pagesize=letter)
        c.drawString(72, 720, 'Finance Approval Document')
        c.save()

        self.fin_doc = Document.objects.create(
            title='Finance Contract',
            file=SimpleUploadedFile('fin.pdf', pdf_buf.getvalue(), content_type='application/pdf'),
            uploaded_by=self.employee_user,
            department=self.dept_finance,
            status='review',
            confidentiality='internal',
        )
        self.hr_doc = Document.objects.create(
            title='HR Policy',
            file=SimpleUploadedFile('hr.pdf', pdf_buf.getvalue(), content_type='application/pdf'),
            uploaded_by=self.employee_user,
            department=self.dept_hr,
            status='review',
            confidentiality='internal',
        )

    def _uploaded_png(self, name='sig.png', color=(37, 99, 235, 255)):
        return SimpleUploadedFile(name, _make_png_bytes(color=color), content_type='image/png')

    def test_organization_stamp_model_clean_rules(self):
        company_with_dept = OrganizationStamp(
            name='Bad Company Stamp',
            stamp_type='company',
            department=self.dept_finance,
            image=self._uploaded_png('bad_company.png'),
        )
        with self.assertRaises(ValidationError):
            company_with_dept.clean()

        dept_without_dept = OrganizationStamp(
            name='Bad Dept Stamp',
            stamp_type='department',
            department=None,
            image=self._uploaded_png('bad_dept.png'),
        )
        with self.assertRaises(ValidationError):
            dept_without_dept.clean()

    def test_stamp_policies_rbac_and_space_scope(self):
        self.assertTrue(sig_policies.can_view_stamps(self.admin_user))
        self.assertTrue(sig_policies.can_view_stamps(self.ceo_user))
        self.assertFalse(sig_policies.can_view_stamps(self.manager_user))
        self.assertFalse(sig_policies.can_view_stamps(self.editor_user))
        self.assertFalse(sig_policies.can_view_stamps(self.employee_user))

        fin_stamp = signature_service.create_organization_stamp(
            user=self.ceo_user,
            name='Finance Stamp',
            stamp_type='department',
            department=self.dept_finance,
            image_file=self._uploaded_png('fin_stamp.png'),
        )
        company_stamp = signature_service.create_organization_stamp(
            user=self.admin_user,
            name='Company Seal',
            stamp_type='company',
            department=None,
            image_file=self._uploaded_png('company_seal.png'),
        )

        self.assertTrue(sig_policies.can_use_stamp(self.ceo_user, fin_stamp, self.fin_doc))
        self.assertFalse(sig_policies.can_use_stamp(self.ceo_user, fin_stamp, self.hr_doc))
        self.assertTrue(sig_policies.can_use_stamp(self.ceo_user, company_stamp, self.hr_doc))
        self.assertFalse(sig_policies.can_use_stamp(self.manager_user, fin_stamp, self.fin_doc))

        fin_stamp.is_active = False
        fin_stamp.save(update_fields=['is_active'])
        self.assertFalse(sig_policies.can_use_stamp(self.ceo_user, fin_stamp, self.fin_doc))

    def test_personal_signature_crud_and_file_cleanup(self):
        sig1 = signature_service.create_personal_signature(
            user=self.employee_user,
            name='Primary Signature',
            title='Analyst',
            image_file=self._uploaded_png('primary.png'),
            is_default=True,
        )
        sig2 = signature_service.create_personal_signature(
            user=self.employee_user,
            name='Secondary Signature',
            title='Senior Analyst',
            signature_data_url=_make_png_data_url((16, 185, 129, 255)),
            is_default=True,
        )

        sig1.refresh_from_db()
        self.assertFalse(sig1.is_default)
        self.assertTrue(sig2.is_default)
        self.assertEqual(list(selectors.get_user_personal_signatures(self.employee_user)), [sig2, sig1])

        old_name = sig1.image.name
        storage = sig1.image.storage
        self.assertTrue(storage.exists(old_name))

        signature_service.update_personal_signature(
            sig1,
            self.employee_user,
            name='Updated Primary',
            image_file=self._uploaded_png('primary_v2.png'),
            is_default=True,
        )
        sig1.refresh_from_db()
        sig2.refresh_from_db()
        self.assertTrue(sig1.is_default)
        self.assertFalse(sig2.is_default)
        self.assertFalse(storage.exists(old_name))
        self.assertTrue(storage.exists(sig1.image.name))

        deleted_name = sig1.image.name
        signature_service.delete_personal_signature(sig1, self.employee_user)
        self.assertFalse(storage.exists(deleted_name))
        self.assertIsNone(selectors.get_personal_signature_by_id(sig1.pk))

    def test_stamp_crud_permission_and_image_validation(self):
        bad_file = SimpleUploadedFile('fake.png', b'not-a-real-png', content_type='image/png')
        with self.assertRaises(ValidationError):
            signature_service.create_personal_signature(
                user=self.employee_user,
                name='Disguised',
                image_file=bad_file,
            )

        with self.assertRaises(PermissionDenied):
            signature_service.create_organization_stamp(
                user=self.manager_user,
                name='Unauthorized Stamp',
                stamp_type='company',
                image_file=self._uploaded_png('unauth.png'),
            )

        stamp = signature_service.create_organization_stamp(
            user=self.admin_user,
            name='Official Company Seal',
            stamp_type='company',
            image_file=self._uploaded_png('seal_v1.png'),
        )
        old_name = stamp.image.name
        storage = stamp.image.storage
        self.assertTrue(storage.exists(old_name))

        signature_service.update_organization_stamp(
            stamp,
            self.ceo_user,
            image_file=self._uploaded_png('seal_v2.png'),
        )
        stamp.refresh_from_db()
        self.assertFalse(storage.exists(old_name))
        self.assertTrue(storage.exists(stamp.image.name))

        current_name = stamp.image.name
        signature_service.delete_organization_stamp(stamp, self.admin_user)
        self.assertFalse(storage.exists(current_name))

    def test_circular_stamp_processing_strips_paper_background_and_rejects_blank(self):
        from PIL import Image, ImageDraw

        # 1. Red circular stamp photographed on wide white paper with an outer gray frame
        white_paper = Image.new('RGB', (260, 200), (255, 255, 255))
        paper_draw = ImageDraw.Draw(white_paper)
        paper_draw.rectangle([10, 10, 250, 190], outline=(215, 215, 215), width=2)
        paper_draw.ellipse([70, 40, 190, 160], outline=(220, 38, 38), width=8)
        paper_draw.line([(90, 100), (170, 100)], fill=(220, 38, 38), width=4)
        red_buf = io.BytesIO()
        white_paper.save(red_buf, format='JPEG', quality=95)
        red_upload = SimpleUploadedFile('red_scan.jpg', red_buf.getvalue(), content_type='image/jpeg')

        red_stamp = signature_service.create_organization_stamp(
            user=self.ceo_user,
            name='Scanned Red Company Stamp',
            stamp_type='company',
            image_file=red_upload,
        )
        self.assertTrue(red_stamp.image.name.endswith('.png'))
        red_bytes = signature_service.read_stamp_image_bytes(red_stamp)
        with Image.open(io.BytesIO(red_bytes)) as processed_red:
            self.assertEqual(processed_red.format, 'PNG')
            self.assertEqual(processed_red.mode, 'RGBA')
            self.assertEqual(processed_red.width, processed_red.height)
            self.assertLess(processed_red.width, 160)
            self.assertEqual(processed_red.getpixel((0, 0))[3], 0)
            # Inner white paper hollow space (between top arc and center bar) becomes transparent
            self.assertEqual(
                processed_red.getpixel((processed_red.width // 2, processed_red.height // 3))[3],
                0,
            )
            # Center horizontal red line remains solid red ink
            center_bar = processed_red.getpixel(
                (processed_red.width // 2, processed_red.height // 2)
            )
            self.assertGreater(center_bar[3], 220)
            self.assertGreater(center_bar[0], center_bar[2] + 80)

        # 2. Blue circular department stamp on light-gray background preserves blue ink
        gray_paper = Image.new('RGB', (220, 220), (242, 242, 242))
        gray_draw = ImageDraw.Draw(gray_paper)
        gray_draw.ellipse([50, 50, 170, 170], outline=(37, 99, 235), width=8)
        gray_draw.ellipse([98, 98, 122, 122], fill=(37, 99, 235))
        blue_buf = io.BytesIO()
        gray_paper.save(blue_buf, format='JPEG', quality=95)
        blue_upload = SimpleUploadedFile('blue_scan.jpg', blue_buf.getvalue(), content_type='image/jpeg')

        blue_stamp = signature_service.create_organization_stamp(
            user=self.ceo_user,
            name='Scanned Blue Dept Stamp',
            stamp_type='department',
            department=self.dept_finance,
            image_file=blue_upload,
        )
        blue_bytes = signature_service.read_stamp_image_bytes(blue_stamp)
        with Image.open(io.BytesIO(blue_bytes)) as processed_blue:
            self.assertEqual(processed_blue.getpixel((0, 0))[3], 0)
            center_dot = processed_blue.getpixel(
                (processed_blue.width // 2, processed_blue.height // 2)
            )
            self.assertGreater(center_dot[3], 220)
            self.assertGreater(center_dot[2], center_dot[0] + 80)

        # 3. Blank white image without visible stamp ink is rejected
        blank_buf = io.BytesIO()
        Image.new('RGB', (120, 120), (255, 255, 255)).save(blank_buf, format='PNG')
        blank_upload = SimpleUploadedFile('blank.png', blank_buf.getvalue(), content_type='image/png')
        with self.assertRaises(ValidationError):
            signature_service.create_organization_stamp(
                user=self.ceo_user,
                name='Blank Stamp',
                stamp_type='company',
                image_file=blank_upload,
            )

    def test_execute_signature_with_personal_sig_stamp_and_ip_safety(self):
        personal_sig = signature_service.create_personal_signature(
            user=self.ceo_user,
            name='CEO Signature',
            title='Chief Executive Officer',
            image_file=self._uploaded_png('ceo_sig.png'),
            is_default=True,
        )
        fin_stamp = signature_service.create_organization_stamp(
            user=self.ceo_user,
            name='Finance Dept Stamp',
            stamp_type='department',
            department=self.dept_finance,
            image_file=self._uploaded_png('fin_stamp.png', color=(220, 38, 38, 255)),
        )

        # Missing signature fails even when stamp is provided
        with self.assertRaises(ValidationError):
            signature_service.execute_document_signature(
                document=self.fin_doc,
                user=self.ceo_user,
                signature_data='',
                stamp=fin_stamp,
            )

        # Untrusted X-Forwarded-For must not spoof ip_address
        spoofed_request = self.factory.post(
            '/',
            REMOTE_ADDR='198.51.100.10',
            HTTP_X_FORWARDED_FOR='203.0.113.99',
        )
        doc_sig = signature_service.execute_document_signature(
            document=self.fin_doc,
            user=self.ceo_user,
            personal_signature=personal_sig,
            stamp=fin_stamp,
            request=spoofed_request,
        )
        self.assertEqual(doc_sig.signature_type, 'personal')
        self.assertEqual(doc_sig.personal_signature, personal_sig)
        self.assertEqual(doc_sig.stamp, fin_stamp)
        self.assertEqual(doc_sig.signer_title, 'Chief Executive Officer')
        self.assertTrue(doc_sig.stamp_image_data.startswith('data:image/png;base64,'))
        self.assertEqual(doc_sig.ip_address, '198.51.100.10')

        # Stamped PDF generation embeds signature, stamp block, and QR code cleanly
        stamped_bytes = stamp_signature_on_pdf(
            self.fin_doc.file,
            doc_sig,
            verify_url=f'https://dms.local/verify/{doc_sig.certificate_id}/',
        )
        pdf_reader = PdfReader(io.BytesIO(stamped_bytes))
        self.assertEqual(len(pdf_reader.pages), 2)
        cert_text = pdf_reader.pages[1].extract_text()
        self.assertIn('CERTIFICATE OF DIGITAL SIGNATURE', cert_text)
        self.assertIn('OFFICIAL STAMP', cert_text)
        self.assertIn('Finance Dept Stamp', cert_text)

    def test_stamp_signature_on_pdf_handles_image_and_non_pdf_documents(self):
        personal_sig = signature_service.create_personal_signature(
            user=self.ceo_user,
            name='CEO Sig',
            image_file=self._uploaded_png('ceo.png'),
        )
        img_doc = Document.objects.create(
            title='Scanned Receipt',
            file=self._uploaded_png('receipt.png', color=(15, 23, 42, 255)),
            uploaded_by=self.ceo_user,
            department=self.dept_finance,
        )
        img_sig = signature_service.execute_document_signature(
            document=img_doc,
            user=self.ceo_user,
            personal_signature=personal_sig,
        )
        img_pdf_bytes = stamp_signature_on_pdf(img_doc.file, img_sig)
        img_reader = PdfReader(io.BytesIO(img_pdf_bytes))
        self.assertEqual(len(img_reader.pages), 2)
        self.assertIn('CERTIFICATE OF DIGITAL SIGNATURE', img_reader.pages[1].extract_text())

        office_doc = Document.objects.create(
            title='Word Memo',
            file=SimpleUploadedFile('memo.docx', b'PK\x03\x04fake-docx-content', content_type='application/octet-stream'),
            uploaded_by=self.ceo_user,
            department=self.dept_finance,
        )
        office_sig = signature_service.execute_document_signature(
            document=office_doc,
            user=self.ceo_user,
            personal_signature=personal_sig,
        )
        office_pdf_bytes = stamp_signature_on_pdf(office_doc.file, office_sig)
        office_reader = PdfReader(io.BytesIO(office_pdf_bytes))
        self.assertEqual(len(office_reader.pages), 1)
        self.assertIn('CERTIFICATE OF DIGITAL SIGNATURE', office_reader.pages[0].extract_text())

    def test_api_personal_signature_and_stamp_views(self):
        # 1. Create personal signature via JSON signatureDataUrl
        list_create_view = PersonalSignatureListCreateAPIView.as_view()
        req = self.factory.post(
            '/api/v1/signatures/personal/',
            {'name': 'Mobile Drawn', 'title': 'Engineer', 'signatureDataUrl': _make_png_data_url(), 'isDefault': True},
            format='json',
        )
        force_authenticate(req, user=self.employee_user)
        resp = list_create_view(req)
        self.assertEqual(resp.status_code, 201)
        sig_id = resp.data['id']
        self.assertTrue(resp.data['isDefault'])
        self.assertIn(f'/api/v1/signatures/personal/{sig_id}/image/', resp.data['imageUrl'])

        # 2. PATCH omitting isDefault preserves existing True
        detail_view = PersonalSignatureDetailAPIView.as_view()
        patch_req = self.factory.patch(
            f'/api/v1/signatures/personal/{sig_id}/',
            {'name': 'Renamed Signature'},
            format='json',
        )
        force_authenticate(patch_req, user=self.employee_user)
        patch_resp = detail_view(patch_req, pk=sig_id)
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.data['name'], 'Renamed Signature')
        self.assertTrue(patch_resp.data['isDefault'])

        # 3. Other user cannot view or fetch image (404)
        img_view = PersonalSignatureImageAPIView.as_view()
        other_req = self.factory.get(f'/api/v1/signatures/personal/{sig_id}/image/')
        force_authenticate(other_req, user=self.manager_user)
        self.assertEqual(img_view(other_req, pk=sig_id).status_code, 404)

        owner_img_req = self.factory.get(f'/api/v1/signatures/personal/{sig_id}/image/')
        force_authenticate(owner_img_req, user=self.employee_user)
        owner_img_resp = img_view(owner_img_req, pk=sig_id)
        self.assertEqual(owner_img_resp.status_code, 200)
        self.assertEqual(owner_img_resp['Cache-Control'], 'private, no-store')

        # 4. Stamps restricted to CEO/Admin (403 for Employee, Editor, Manager)
        stamp_list_view = OrganizationStampListCreateAPIView.as_view()
        for denied_user in (self.employee_user, self.editor_user, self.manager_user):
            denied_req = self.factory.get('/api/v1/signatures/stamps/')
            force_authenticate(denied_req, user=denied_user)
            self.assertEqual(stamp_list_view(denied_req).status_code, 403)

        # CEO creates department stamp
        create_stamp_req = self.factory.post(
            '/api/v1/signatures/stamps/',
            {
                'name': 'Finance Official Stamp',
                'stampType': 'department',
                'department': self.dept_finance.pk,
                'image': self._uploaded_png('fin_api.png'),
            },
            format='multipart',
        )
        force_authenticate(create_stamp_req, user=self.ceo_user)
        create_stamp_resp = stamp_list_view(create_stamp_req)
        self.assertEqual(create_stamp_resp.status_code, 201)
        stamp_id = create_stamp_resp.data['id']

        # Filter stamps
        filter_req = self.factory.get('/api/v1/signatures/stamps/?stamp_type=department&active=1')
        force_authenticate(filter_req, user=self.admin_user)
        filter_resp = stamp_list_view(filter_req)
        self.assertEqual(filter_resp.status_code, 200)
        self.assertEqual(filter_resp.data['count'], 1)

        # Stamp image endpoint
        stamp_img_view = OrganizationStampImageAPIView.as_view()
        stamp_img_req = self.factory.get(f'/api/v1/signatures/stamps/{stamp_id}/image/')
        force_authenticate(stamp_img_req, user=self.ceo_user)
        stamp_img_resp = stamp_img_view(stamp_img_req, pk=stamp_id)
        self.assertEqual(stamp_img_resp.status_code, 200)
        self.assertEqual(stamp_img_resp['Cache-Control'], 'private, no-store')

        # 5. Sign request with personalSignatureId + stampId + CertificatePDFDownloadAPIView
        ceo_sig = signature_service.create_personal_signature(
            user=self.ceo_user,
            name='CEO Saved',
            image_file=self._uploaded_png('ceo_api.png'),
        )
        sig_req_hr = SignatureRequest.objects.create(
            document=self.hr_doc,
            requester=self.employee_user,
            assigned_to=self.ceo_user,
        )
        sign_view = SignSignatureRequestAPIView.as_view()

        # Department mismatch returns 400
        mismatch_req = self.factory.post(
            f'/api/v1/signatures/{sig_req_hr.pk}/sign/',
            {'personalSignatureId': ceo_sig.pk, 'stampId': stamp_id},
            format='json',
        )
        force_authenticate(mismatch_req, user=self.ceo_user)
        mismatch_resp = sign_view(mismatch_req, request_id=sig_req_hr.pk)
        self.assertEqual(mismatch_resp.status_code, 400)

        # Matching department succeeds (200)
        sig_req_fin = SignatureRequest.objects.create(
            document=self.fin_doc,
            requester=self.employee_user,
            assigned_to=self.ceo_user,
        )
        ok_req = self.factory.post(
            f'/api/v1/signatures/{sig_req_fin.pk}/sign/',
            {'personalSignatureId': ceo_sig.pk, 'stampId': stamp_id},
            format='json',
        )
        force_authenticate(ok_req, user=self.ceo_user)
        ok_resp = sign_view(ok_req, request_id=sig_req_fin.pk)
        self.assertEqual(ok_resp.status_code, 200)
        cert_id = ok_resp.data['signature']['certificateId']
        self.assertEqual(ok_resp.data['signature']['stampId'], stamp_id)
        self.assertEqual(ok_resp.data['signature']['personalSignatureId'], ceo_sig.pk)

        # Certificate PDF download endpoint
        cert_pdf_view = CertificatePDFDownloadAPIView.as_view()
        pdf_req = self.factory.get(f'/api/v1/signatures/certificates/{cert_id}/pdf/')
        force_authenticate(pdf_req, user=self.employee_user)
        pdf_resp = cert_pdf_view(pdf_req, certificate_id=cert_id)
        self.assertEqual(pdf_resp.status_code, 200)
        self.assertEqual(pdf_resp['Content-Type'], 'application/pdf')
        self.assertEqual(pdf_resp['Cache-Control'], 'private, no-store')
        self.assertIn('attachment;', pdf_resp['Content-Disposition'])
        self.assertIn(b'%PDF-', pdf_resp.content)

        # Unauthorized viewer receives 404
        outsider = User.objects.create_user(username='outsider', password='password123')
        UserProfile.objects.create(user=outsider, department=self.dept_hr)
        denied_pdf_req = self.factory.get(f'/api/v1/signatures/certificates/{cert_id}/pdf/')
        force_authenticate(denied_pdf_req, user=outsider)
        self.assertEqual(cert_pdf_view(denied_pdf_req, certificate_id=cert_id).status_code, 404)

        # Stamp detail DELETE
        stamp_detail_view = OrganizationStampDetailAPIView.as_view()
        del_stamp_req = self.factory.delete(f'/api/v1/signatures/stamps/{stamp_id}/')
        force_authenticate(del_stamp_req, user=self.admin_user)
        self.assertEqual(stamp_detail_view(del_stamp_req, pk=stamp_id).status_code, 200)



