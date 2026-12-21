from django.core.exceptions import ValidationError
from django.db import models
from django.contrib.auth.models import User
from documents.models import Document
from documents.storage import EncryptedFileSystemStorage
from services.crypto_service import generate_certificate_id, calculate_file_hash, verify_file_hash


class PersonalSignature(models.Model):
    """Stores reusable personal signature images owned by an individual user."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='personal_signatures')
    name = models.CharField(max_length=120)
    title = models.CharField(max_length=150, blank=True)
    image = models.ImageField(upload_to='signatures/personal/', storage=EncryptedFileSystemStorage())
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-is_default', '-updated_at']

    def __str__(self):
        return f"{self.name} ({self.user.username})"


class OrganizationStamp(models.Model):
    """Stores official department and company stamp images managed by CEO/Admin."""

    STAMP_TYPE_CHOICES = [
        ('department', 'ຕາຈຳພະແນກ (Department Stamp)'),
        ('company', 'ຕາຈຳບໍລິສັດ (Company Stamp)'),
    ]

    name = models.CharField(max_length=150)
    stamp_type = models.CharField(max_length=20, choices=STAMP_TYPE_CHOICES)
    department = models.ForeignKey(
        'accounts.Department',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='stamps',
    )
    image = models.ImageField(upload_to='signatures/stamps/', storage=EncryptedFileSystemStorage())
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_stamps',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['stamp_type', 'name']

    def clean(self):
        super().clean()
        if self.stamp_type == 'company' and self.department is not None:
            raise ValidationError({'department': 'Company stamps must not be assigned to a department.'})
        if self.stamp_type == 'department' and self.department is None:
            raise ValidationError({'department': 'Department stamps must be assigned to a department.'})

    def __str__(self):
        return f"{self.name} ({self.get_stamp_type_display()})"


class SavedSignature(models.Model):
    """
    ບັນທຶກລາຍເຊັນປະຈຳຕົວຂອງຜູ້ໃຊ້ ສຳລັບນຳມາເຊັນແບບ 1-Click
    """
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='saved_signature')
    signature_data_url = models.TextField(help_text="Base64 Data URL ຂອງຮູບລາຍເຊັນ")
    title = models.CharField(max_length=100, blank=True, help_text="ຕຳແໜ່ງປະຈຳຕົວຜູ້ເຊັນ (ເຊັ່ນ: CEO / Managing Director)")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Saved Signature of {self.user.username}"


class DocumentSignature(models.Model):
    """
    ບັນທຶກການລາຍເຊັນ Digital Signature ພ້ອມ Cryptographic Hash ແລະ ໃບຢັ້ງຢືນ Certificate
    """
    SIGNATURE_TYPE_CHOICES = [
        ('draw', 'ແຕ້ມລາຍເຊັນ'),
        ('upload', 'ອັບໂຫຼດຮູບລາຍເຊັນ'),
        ('saved', 'ໃຊ້ລາຍເຊັນທີ່ບັນທຶກໄວ້'),
        ('personal', 'ລາຍເຊັນສ່ວນຕົວ'),
    ]

    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='signatures')
    signer = models.ForeignKey(User, on_delete=models.CASCADE, related_name='digital_signatures')
    signer_title = models.CharField(max_length=150, blank=True, help_text="ຕຳແໜ່ງ ຫຼື ພະແນກຂອງຜູ້ເຊັນ")
    signature_image_data = models.TextField(help_text="Base64 Data URL ຂອງລາຍເຊັນ")
    signature_type = models.CharField(max_length=20, choices=SIGNATURE_TYPE_CHOICES, default='draw')
    personal_signature = models.ForeignKey(
        PersonalSignature,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='document_signatures',
    )
    stamp = models.ForeignKey(
        OrganizationStamp,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='document_signatures',
    )
    stamp_image_data = models.TextField(
        blank=True,
        default='',
        help_text="Base64 Data URL snapshot of the applied stamp at signing time",
    )
    
    # Cryptographic Integrity
    document_hash = models.CharField(max_length=64, help_text="SHA-256 Hash ຂອງເອກະສານຕອນທີ່ເຊັນ")
    certificate_id = models.CharField(max_length=64, unique=True, default=generate_certificate_id)
    
    notes = models.TextField(blank=True, help_text="ໝາຍເຫດ ຫຼື ເຫດຜົນໃນການເຊັນ")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    signed_at = models.DateTimeField(auto_now_add=True)

    def is_document_intact(self):
        """
        ກວດສອບວ່າໄຟລ໌ເອກະສານປັດຈຸບັນຍັງຄົງກົງກັບ SHA-256 Hash ຕອນທີ່ເຊັນຫຼືບໍ່
        (Anti-Tampering Verification)
        """
        try:
            if not self.document or not self.document.file:
                return False
            return verify_file_hash(self.document.file, self.document_hash)
        except Exception:
            return False

    class Meta:
        ordering = ['-signed_at']

    def __str__(self):
        return f"Signature on {self.document.title} by {self.signer.username} ({self.certificate_id})"


class SignatureRequest(models.Model):
    """
    ຄຳຮ້ອງຂໍໃຫ້ສະມາຊິກເຂົ້າມາເຊັນເອກະສານ (Workflow Assignment)
    """
    STATUS_CHOICES = [
        ('pending', 'ລໍຖ້າການເຊັນ'),
        ('signed', 'ເຊັນແລ້ວ'),
        ('declined', 'ປະຕິເສດ'),
    ]

    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='signature_requests')
    requester = models.ForeignKey(User, on_delete=models.CASCADE, related_name='sent_signature_requests')
    assigned_to = models.ForeignKey(User, on_delete=models.CASCADE, related_name='received_signature_requests')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    message = models.TextField(blank=True, help_text="ຂໍ້ຄວາມແຈ້ງເຕືອນຫາຜູ້ເຊັນ")
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Request for {self.assigned_to.username} to sign {self.document.title} ({self.status})"
