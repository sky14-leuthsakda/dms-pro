from django.core.exceptions import ImproperlyConfigured
from django.core.files.storage import FileSystemStorage
from django.core.files.base import ContentFile, File
from django.conf import settings
from cryptography.fernet import Fernet


class EncryptedFileSystemStorage(FileSystemStorage):
    """Encrypts files with Fernet on save and decrypts transparently on open."""

    def _get_fernet(self):
        key = getattr(settings, 'FILE_ENCRYPTION_KEY', None)
        if not key:
            raise ImproperlyConfigured('FILE_ENCRYPTION_KEY must be configured for encrypted document storage.')
        return Fernet(key.encode() if isinstance(key, str) else key)

    def _save(self, name, content):
        fernet = self._get_fernet()
        raw_data = content.read()
        encrypted_data = fernet.encrypt(raw_data)
        content_file = ContentFile(encrypted_data)
        return super()._save(name, content_file)

    def _open(self, name, mode='rb'):
        fernet = self._get_fernet()
        file = super()._open(name, mode)
        encrypted_data = file.read()
        decrypted_data = fernet.decrypt(encrypted_data)
        return File(ContentFile(decrypted_data))
