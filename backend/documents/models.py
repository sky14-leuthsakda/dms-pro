from django.db import models
from django.contrib.auth.models import User
import os
from django.utils.text import slugify
from .validators import validate_file_size, validate_file_extension
from .storage import EncryptedFileSystemStorage

class Category(models.Model):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name

    class Meta:
        verbose_name_plural = 'Categories'

class Document(models.Model):
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    file = models.FileField(
        upload_to='documents/',
        storage=EncryptedFileSystemStorage(),
        validators=[validate_file_size, validate_file_extension]
    )
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, blank=True)
    uploaded_by = models.ForeignKey(User, on_delete=models.CASCADE)
    extracted_text = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title

    def filename(self):
        return os.path.basename(self.file.name)

    def file_extension(self):
        """ດຶງນາມສະກຸນໄຟລ໌ ເປັນຕົວພິມນ້ອຍ ເຊັ່ນ '.pdf'"""
        return os.path.splitext(self.file.name)[1].lower()

    def is_previewable(self):
        """ກວດວ່າໄຟລ໌ນີ້ preview ໄດ້ໃນ browser ບໍ (pdf/ຮູບພາບ)"""
        return self.file_extension() in ['.pdf', '.jpg', '.jpeg', '.png']

class DocumentVersion(models.Model):
    """ເກັບປະຫວັດສະບັບເກົ່າຂອງເອກະສານ — ສ້າງທຸກຄັ້ງທີ່ file ຖືກແທນທີ່ດ້ວຍໄຟລ໌ໃໝ່"""

    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='versions')
    file = models.FileField(storage=EncryptedFileSystemStorage())
    version_number = models.PositiveIntegerField()
    edited_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-version_number']

    def filename(self):
        return os.path.basename(self.file.name)

    def __str__(self):
        return f"{self.document.title} - v{self.version_number}"    
    
class AuditLog(models.Model):
    # ປະເພດການກະທຳທີ່ອະນຸຍາດ
    ACTION_CHOICES = [
        ('upload', 'ອັບໂຫຼດ'),
        ('edit', 'ແກ້ໄຂ'),
        ('delete', 'ລົບ'),
        ('download', 'ດາວໂຫຼດ'),
        ('login', 'ເຂົ້າສູ່ລະບົບ'),
        ('logout', 'ອອກຈາກລະບົບ'),
    ]

    # ຜູ້ໃຊ້ທີ່ກະທຳ — ຖ້າລົບ user ໃຫ້ຕັ້ງເປັນ null
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)

    # ປະເພດການກະທຳ ເຊັ່ນ upload, edit, delete
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)

    # ເອກະສານທີ່ກ່ຽວຂ້ອງ — ອາດຈະຫວ່າງໄດ້ ເຊັ່ນ login ບໍ່ມີ document
    document = models.ForeignKey(Document, on_delete=models.SET_NULL, null=True, blank=True)

    # ຂໍ້ຄວາມອະທິບາຍການກະທຳ
    description = models.TextField(blank=True)

    # IP address ຂອງຜູ້ໃຊ້
    ip_address = models.GenericIPAddressField(null=True, blank=True)

    # ວັນທີ-ເວລາທີ່ກະທຳ
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user} - {self.action} - {self.created_at}"

    class Meta:
        # ຮຽງລຳດັບຈາກໃໝ່ໄປເກົ່າ
        ordering = ['-created_at']
        verbose_name = 'Audit Log'
        verbose_name_plural = 'Audit Logs'