from django.db import models
from django.contrib.auth.models import User
import os
import secrets
from django.utils import timezone
from .validators import validate_file_size, validate_file_extension
from .storage import EncryptedFileSystemStorage


class Category(models.Model):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    icon = models.CharField(max_length=50, default='bi-folder2', blank=True)
    color = models.CharField(max_length=20, default='#3b82f6', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name

    class Meta:
        verbose_name_plural = 'Categories'
        ordering = ['name']


class Tag(models.Model):
    name = models.CharField(max_length=50, unique=True)
    color = models.CharField(max_length=20, default='#6366f1')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name

    class Meta:
        ordering = ['name']


class Document(models.Model):
    STATUS_CHOICES = [
        ('draft', 'ຮ່າງ'),
        ('review', 'ກຳລັງກວດສອບ'),
        ('approved', 'ອະນຸມັດແລ້ວ'),
        ('archived', 'ເກັບໄວ້'),
    ]

    CONFIDENTIALITY_CHOICES = [
        ('public', 'ທົ່ວໄປ'),
        ('internal', 'ພາຍໃນ'),
        ('confidential', 'ລັບ'),
        ('restricted', 'ລັບທີ່ສຸດ'),
    ]

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    file = models.FileField(
        upload_to='documents/',
        storage=EncryptedFileSystemStorage(),
        validators=[validate_file_size, validate_file_extension]
    )
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, blank=True, related_name='documents')
    department = models.ForeignKey(
        'accounts.Department',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='documents',
    )
    tags = models.ManyToManyField(Tag, blank=True, related_name='documents')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='approved')
    confidentiality = models.CharField(max_length=20, choices=CONFIDENTIALITY_CHOICES, default='internal')
    uploaded_by = models.ForeignKey(User, on_delete=models.CASCADE, related_name='uploaded_documents')
    extracted_text = models.TextField(blank=True, default='')
    file_size = models.BigIntegerField(default=0, help_text='ຂະໜາດໄຟລ໌ (Bytes)')
    download_count = models.PositiveIntegerField(default=0)
    view_count = models.PositiveIntegerField(default=0)
    is_deleted = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(null=True, blank=True)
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
        """ກວດວ່າໄຟລ໌ນີ້ preview ໄດ້ໃນ browser ບໍ (pdf/ຮູບພາບ/text)"""
        return self.file_extension() in ['.pdf', '.jpg', '.jpeg', '.png', '.txt']

    def human_file_size(self):
        """ແປງຂະໜາດ bytes ເປັນ KB / MB ທີ່ອ່ານງ່າຍ"""
        size = self.file_size or 0
        if size == 0 and self.file:
            try:
                size = self.file.size
            except Exception:
                size = 0
        if size < 1024:
            return f"{size} B"
        elif size < 1024 * 1024:
            return f"{round(size / 1024, 1)} KB"
        else:
            return f"{round(size / (1024 * 1024), 2)} MB"

    def file_icon(self):
        """Return the file-type icon using the shared primary color."""
        ext = self.file_extension()
        icons = {
            '.pdf': 'bi-filetype-pdf document-type-icon',
            '.doc': 'bi-filetype-doc document-type-icon',
            '.docx': 'bi-filetype-docx document-type-icon',
            '.xls': 'bi-filetype-xls document-type-icon',
            '.xlsx': 'bi-filetype-xlsx document-type-icon',
            '.ppt': 'bi-filetype-ppt document-type-icon',
            '.pptx': 'bi-filetype-pptx document-type-icon',
            '.jpg': 'bi-file-earmark-image document-type-icon',
            '.jpeg': 'bi-file-earmark-image document-type-icon',
            '.png': 'bi-file-earmark-image document-type-icon',
            '.txt': 'bi-filetype-txt document-type-icon',
        }
        return icons.get(ext, 'bi-file-earmark-text document-type-icon')

    def save(self, *args, **kwargs):
        if self.file and hasattr(self.file, 'size') and not self.file_size:
            try:
                self.file_size = self.file.size
            except Exception:
                pass
        super().save(*args, **kwargs)


class Notification(models.Model):
    """Persistent in-app and SSE notification delivered to a target recipient."""

    TYPE_CHOICES = [
        ('doc_upload', 'ອັບໂຫຼດເອກະສານໃໝ່'),
        ('sig_request', 'ຄຳຮ້ອງຂໍລາຍເຊັນ'),
        ('sig_signed', 'ເອກະສານຖືກເຊັນແລ້ວ'),
        ('sig_declined', 'ປະຕິເສດການເຊັນ'),
        ('doc_comment', 'ຄຳເຫັນໃໝ່'),
    ]

    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    actor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='sent_notifications',
    )
    notification_type = models.CharField(max_length=20, choices=TYPE_CHOICES)
    title = models.CharField(max_length=255)
    message = models.TextField(blank=True)
    document = models.ForeignKey(
        Document,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications',
    )
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['recipient', 'is_read', '-created_at']),
        ]

    def __str__(self):
        return f'{self.recipient.username}: {self.title}'

    class Meta:
        ordering = ['-created_at']


class DocumentVersion(models.Model):
    """ເກັບປະຫວັດສະບັບເກົ່າຂອງເອກະສານ — ສ້າງທຸກຄັ້ງທີ່ file ຖືກແທນທີ່ດ້ວຍໄຟລ໌ໃໝ່"""
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='versions')
    file = models.FileField(storage=EncryptedFileSystemStorage())
    version_number = models.PositiveIntegerField()
    file_size = models.BigIntegerField(default=0)
    note = models.CharField(max_length=255, blank=True)
    edited_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-version_number']

    def filename(self):
        return os.path.basename(self.file.name)

    def human_file_size(self):
        size = self.file_size or 0
        if size == 0 and self.file:
            try:
                size = self.file.size
            except Exception:
                size = 0
        if size < 1024:
            return f"{size} B"
        elif size < 1024 * 1024:
            return f"{round(size / 1024, 1)} KB"
        else:
            return f"{round(size / (1024 * 1024), 2)} MB"

    def __str__(self):
        return f"{self.document.title} - v{self.version_number}"


class DocumentFavorite(models.Model):
    """ບັນທຶກເອກະສານທີ່ຜູ້ໃຊ້ຕິດດາວ (Bookmark / Starred)"""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='favorites')
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='favorited_by')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'document')
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.username} ⭐ {self.document.title}"


class DocumentComment(models.Model):
    """ຄຳເຫັນ ແລະ ບັນທຶກພາຍໃນເອກະສານ"""
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='comments')
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    comment = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        return f"{self.user.username} on {self.document.title}: {self.comment[:30]}"


class DocumentShare(models.Model):
    """ລິ້ງແບ່ງປັນເອກະສານສາທາລະນະ"""
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='shares')
    token = models.CharField(max_length=64, unique=True, default=secrets.token_urlsafe)
    created_by = models.ForeignKey(User, on_delete=models.CASCADE)
    allow_download = models.BooleanField(default=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def is_valid(self):
        if not self.expires_at:
            return True
        return timezone.now() <= self.expires_at

    def __str__(self):
        return f"Share {self.document.title} by {self.created_by.username}"


class AuditLog(models.Model):
    ACTION_CHOICES = [
        ('upload', 'ອັບໂຫຼດ'),
        ('edit', 'ແກ້ໄຂ'),
        ('delete', 'ລົບ (ຖັງຂີ້ເຫຍື້ອ)'),
        ('restore', 'ກູ້ຄືນ'),
        ('perm_delete', 'ລົບຖາວອນ'),
        ('download', 'ດາວໂຫຼດ'),
        ('preview', 'ເບິ່ງເອກະສານ'),
        ('share', 'ສ້າງລິ້ງແບ່ງປັນ'),
        ('comment', 'ເພີ່ມຄຳເຫັນ'),
        ('sign', 'ເຊັນເອກະສານ'),
        ('decline', 'ປະຕິເສດການເຊັນ'),
        ('login', 'ເຂົ້າສູ່ລະບົບ'),
        ('logout', 'ອອກຈາກລະບົບ'),
    ]

    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)
    document = models.ForeignKey(Document, on_delete=models.SET_NULL, null=True, blank=True)
    description = models.TextField(blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user} - {self.action} - {self.created_at}"

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Audit Log'
        verbose_name_plural = 'Audit Logs'


class DocumentTemplate(models.Model):
    """Reusable organization-wide or department-scoped starter document templates."""

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    file = models.FileField(
        upload_to='templates/',
        storage=EncryptedFileSystemStorage(),
        validators=[validate_file_size, validate_file_extension],
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='templates',
    )
    department = models.ForeignKey(
        'accounts.Department',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='templates',
        help_text='Leave blank for organization-wide templates',
    )
    file_size = models.BigIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_templates',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['title']

    def __str__(self):
        return self.title

    def filename(self):
        return os.path.basename(self.file.name)

    def file_extension(self):
        return os.path.splitext(self.file.name)[1].lower()

    def save(self, *args, **kwargs):
        if self.file and hasattr(self.file, 'size') and not self.file_size:
            try:
                self.file_size = self.file.size
            except Exception:
                pass
        super().save(*args, **kwargs)


class Notification(models.Model):
    """Persistent in-app and SSE notification delivered to a target recipient."""

    TYPE_CHOICES = [
        ('doc_upload', 'ອັບໂຫຼດເອກະສານໃໝ່'),
        ('sig_request', 'ຄຳຮ້ອງຂໍລາຍເຊັນ'),
        ('sig_signed', 'ເອກະສານຖືກເຊັນແລ້ວ'),
        ('sig_declined', 'ປະຕິເສດການເຊັນ'),
        ('doc_comment', 'ຄຳເຫັນໃໝ່'),
    ]

    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    actor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='sent_notifications',
    )
    notification_type = models.CharField(max_length=20, choices=TYPE_CHOICES)
    title = models.CharField(max_length=255)
    message = models.TextField(blank=True)
    document = models.ForeignKey(
        Document,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications',
    )
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['recipient', 'is_read', '-created_at']),
        ]

    def __str__(self):
        return f'{self.recipient.username}: {self.title}'