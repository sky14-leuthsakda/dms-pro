from django.test import TestCase, Client
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from documents.models import Document
from .models import DocumentSignature, SignatureRequest, SavedSignature
from . import selectors
from .services import signature_service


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


