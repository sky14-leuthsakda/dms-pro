from django.test import TestCase, Client
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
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
