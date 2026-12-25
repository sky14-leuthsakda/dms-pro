from typing import Optional

from django.core.exceptions import ValidationError as DjangoValidationError
from django.urls import NoReverseMatch, reverse
from rest_framework import serializers

from accounts.models import Department
from api.v1.serializers.auth_serializers import _resolve_user_role
from api.v1.serializers.document_serializers import DocumentAuthorSerializer, DocumentSummarySerializer
from documents.validators import validate_image_file
from signatures.models import (
    DocumentSignature,
    OrganizationStamp,
    PersonalSignature,
    SavedSignature,
    SignatureRequest,
)
from signatures.services.signature_service import decode_signature_data_url


class PersonalSignatureSerializer(serializers.ModelSerializer):
    """Serialize and validate reusable user personal signature images."""

    isDefault = serializers.BooleanField(source='is_default', required=False, default=False)
    image = serializers.ImageField(required=False, write_only=True)
    signatureDataUrl = serializers.CharField(required=False, allow_blank=True, write_only=True)
    imageUrl = serializers.SerializerMethodField()
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    updatedAt = serializers.DateTimeField(source='updated_at', read_only=True)

    class Meta:
        model = PersonalSignature
        fields = [
            'id',
            'name',
            'title',
            'isDefault',
            'image',
            'signatureDataUrl',
            'imageUrl',
            'createdAt',
            'updatedAt',
        ]

    def validate_image(self, value):
        if value is not None:
            try:
                validate_image_file(value, max_size=5 * 1024 * 1024)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(exc.messages)
        return value

    def validate_signatureDataUrl(self, value):
        if value:
            try:
                decode_signature_data_url(value)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(exc.messages)
        return value

    def validate(self, attrs):
        if self.instance is None:
            has_image = attrs.get('image') is not None
            has_data_url = bool((attrs.get('signatureDataUrl') or '').strip())
            if not has_image and not has_data_url:
                raise serializers.ValidationError(
                    {'image': 'Either an image file or signatureDataUrl is required.'}
                )
        return attrs

    def get_imageUrl(self, obj) -> Optional[str]:
        if not obj.image:
            return None
        try:
            path = reverse('api_v1_personal_signature_image', kwargs={'pk': obj.pk})
        except NoReverseMatch:
            path = f'/api/v1/signatures/personal/{obj.pk}/image/'
        request = self.context.get('request')
        return request.build_absolute_uri(path) if request else path


class OrganizationStampSerializer(serializers.ModelSerializer):
    """Serialize and validate department and company stamps (CEO/Admin only)."""

    stampType = serializers.ChoiceField(
        source='stamp_type',
        choices=OrganizationStamp.STAMP_TYPE_CHOICES,
    )
    stampTypeDisplay = serializers.CharField(source='get_stamp_type_display', read_only=True)
    department = serializers.PrimaryKeyRelatedField(
        queryset=Department.objects.all(),
        required=False,
        allow_null=True,
    )
    departmentName = serializers.SerializerMethodField()
    isActive = serializers.BooleanField(source='is_active', required=False, default=True)
    image = serializers.ImageField(required=False, write_only=True)
    imageUrl = serializers.SerializerMethodField()
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    updatedAt = serializers.DateTimeField(source='updated_at', read_only=True)

    class Meta:
        model = OrganizationStamp
        fields = [
            'id',
            'name',
            'stampType',
            'stampTypeDisplay',
            'department',
            'departmentName',
            'isActive',
            'image',
            'imageUrl',
            'createdAt',
            'updatedAt',
        ]

    def validate_image(self, value):
        if value is not None:
            try:
                validate_image_file(value, max_size=5 * 1024 * 1024)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(exc.messages)
        return value

    def validate(self, attrs):
        if self.instance is None and attrs.get('image') is None:
            raise serializers.ValidationError({'image': 'Stamp image is required.'})

        stamp_type = attrs.get('stamp_type', self.instance.stamp_type if self.instance else None)
        if 'department' in attrs:
            department = attrs.get('department')
        elif self.instance is not None:
            department = self.instance.department
        else:
            department = None

        if stamp_type == 'company' and department is not None:
            raise serializers.ValidationError(
                {'department': 'Company stamps must not be assigned to a department.'}
            )
        if stamp_type == 'department' and department is None:
            raise serializers.ValidationError(
                {'department': 'Department stamps must be assigned to a department.'}
            )
        return attrs

    def get_departmentName(self, obj) -> Optional[str]:
        return obj.department.name if obj.department else None

    def get_imageUrl(self, obj) -> Optional[str]:
        if not obj.image:
            return None
        try:
            path = reverse('api_v1_stamp_image', kwargs={'pk': obj.pk})
        except NoReverseMatch:
            path = f'/api/v1/signatures/stamps/{obj.pk}/image/'
        request = self.context.get('request')
        return request.build_absolute_uri(path) if request else path


class OrganizationStampPreviewSerializer(serializers.Serializer):
    """Validate an uploaded image for live circular stamp extraction preview."""

    image = serializers.ImageField(required=True, write_only=True)

    def validate_image(self, value):
        try:
            validate_image_file(value, max_size=5 * 1024 * 1024)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        return value


class OrganizationStampPreviewResponseSerializer(serializers.Serializer):
    """Response payload returning the extracted transparent circular PNG preview."""

    previewDataUrl = serializers.CharField(read_only=True)
    width = serializers.IntegerField(read_only=True)
    height = serializers.IntegerField(read_only=True)


class SignatureRequestSerializer(serializers.ModelSerializer):
    """Serialize workflow signature requests for inbox and sent queues."""

    document = DocumentSummarySerializer(read_only=True)
    requester = DocumentAuthorSerializer(read_only=True)
    assignedTo = DocumentAuthorSerializer(source='assigned_to', read_only=True)
    statusDisplay = serializers.CharField(source='get_status_display', read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    completedAt = serializers.DateTimeField(source='completed_at', read_only=True)

    class Meta:
        model = SignatureRequest
        fields = [
            'id',
            'document',
            'requester',
            'assignedTo',
            'status',
            'statusDisplay',
            'message',
            'createdAt',
            'completedAt',
        ]


class SignatureRequestCreateSerializer(serializers.Serializer):
    """Validate signature request creation payload."""

    assignedTo = serializers.IntegerField(required=True, min_value=1)
    message = serializers.CharField(required=False, allow_blank=True, default='', max_length=1000)


class SignDocumentActionSerializer(serializers.Serializer):
    """Validate digital signature execution payload from Mobile or API clients."""

    signature = serializers.CharField(required=False, allow_blank=True, default='')
    useSaved = serializers.BooleanField(required=False, default=False)
    personalSignatureId = serializers.IntegerField(required=False, allow_null=True, default=None, min_value=1)
    stampId = serializers.IntegerField(required=False, allow_null=True, default=None, min_value=1)
    signerTitle = serializers.CharField(required=False, allow_blank=True, default='', max_length=150)
    signatureType = serializers.ChoiceField(
        choices=['draw', 'upload', 'saved', 'personal'],
        required=False,
        default='draw',
    )
    notes = serializers.CharField(required=False, allow_blank=True, default='', max_length=1000)


class DeclineSignatureActionSerializer(serializers.Serializer):
    """Validate optional decline reason."""

    reason = serializers.CharField(required=False, allow_blank=True, default='', max_length=500)


class SavedSignatureSerializer(serializers.ModelSerializer):
    """Serialize and validate the user's saved profile signature."""

    signatureDataUrl = serializers.CharField(source='signature_data_url')
    updatedAt = serializers.DateTimeField(source='updated_at', read_only=True)

    class Meta:
        model = SavedSignature
        fields = ['signatureDataUrl', 'title', 'updatedAt']


class DocumentSignatureSerializer(serializers.ModelSerializer):
    """Serialize completed cryptographic document signatures and certificate verification."""

    certificateId = serializers.CharField(source='certificate_id', read_only=True)
    signer = DocumentAuthorSerializer(read_only=True)
    signerTitle = serializers.CharField(source='signer_title', read_only=True)
    signatureType = serializers.CharField(source='signature_type', read_only=True)
    personalSignatureId = serializers.IntegerField(source='personal_signature_id', read_only=True)
    stampId = serializers.IntegerField(source='stamp_id', read_only=True)
    stampName = serializers.SerializerMethodField()
    stampType = serializers.SerializerMethodField()
    documentHash = serializers.CharField(source='document_hash', read_only=True)
    documentId = serializers.IntegerField(source='document_id', read_only=True)
    documentTitle = serializers.CharField(source='document.title', read_only=True)
    isDocumentIntact = serializers.SerializerMethodField()
    signedAt = serializers.DateTimeField(source='signed_at', read_only=True)

    class Meta:
        model = DocumentSignature
        fields = [
            'id',
            'certificateId',
            'documentId',
            'documentTitle',
            'signer',
            'signerTitle',
            'signatureType',
            'personalSignatureId',
            'stampId',
            'stampName',
            'stampType',
            'documentHash',
            'isDocumentIntact',
            'notes',
            'signedAt',
        ]

    def get_stampName(self, obj) -> Optional[str]:
        return obj.stamp.name if obj.stamp else None

    def get_stampType(self, obj) -> Optional[str]:
        return obj.stamp.stamp_type if obj.stamp else None

    def get_isDocumentIntact(self, obj) -> bool:
        return obj.is_document_intact()


class SignerOptionSerializer(serializers.Serializer):
    """Serialize active organization users eligible to receive signature requests."""

    id = serializers.IntegerField(read_only=True)
    username = serializers.CharField(read_only=True)
    fullName = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    department = serializers.SerializerMethodField()

    def get_fullName(self, obj) -> str:
        return obj.get_full_name().strip() or obj.username

    def get_role(self, obj) -> str:
        return _resolve_user_role(obj)

    def get_department(self, obj) -> Optional[str]:
        profile = getattr(obj, 'profile', None)
        if profile and profile.department:
            return profile.department.name
        return None
