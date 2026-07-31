from django.core.files.storage import FileSystemStorage
from django.core.files.base import ContentFile, File
from django.conf import settings
from cryptography.fernet import Fernet


class EncryptedFileSystemStorage(FileSystemStorage):
    """
    Storage ພິເສດ: ເຂົ້າລະຫັດໄຟລ໌ອັດຕະໂນມັດຕອນບັນທຶກ (_save)
    ແລະ ຖອດລະຫັດອັດຕະໂນມັດຕອນອ່ານ (_open)
    """

    def _get_fernet(self):
        return Fernet(settings.FILE_ENCRYPTION_KEY.encode())

    def _save(self, name, content):
        # ອ່ານເນື້ອຫາໄຟລ໌ຕົ້ນສະບັບ ແລ້ວເຂົ້າລະຫັດກ່ອນບັນທຶກ
        fernet = self._get_fernet()
        raw_data = content.read()
        encrypted_data = fernet.encrypt(raw_data)
        # ໃຊ້ ContentFile ແທນ io.BytesIO ທຳມະດາ ເພາະ Django ຕ້ອງການ method .chunks()
        content_file = ContentFile(encrypted_data)
        return super()._save(name, content_file)

    def _open(self, name, mode='rb'):
        # ອ່ານໄຟລ໌ທີ່ເຂົ້າລະຫັດໄວ້ ແລ້ວຖອດລະຫັດກ່ອນສົ່ງຄືນ
        fernet = self._get_fernet()
        file = super()._open(name, mode)
        encrypted_data = file.read()
        decrypted_data = fernet.decrypt(encrypted_data)
        return File(ContentFile(decrypted_data))