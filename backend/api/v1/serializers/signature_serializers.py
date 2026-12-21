from rest_framework import serializers

from api.v1.serializers.auth_serializers import _resolve_user_role
from api.v1.serializers.document_serializers import DocumentAuthorSerializer, DocumentSummarySerializer
from signatures.models import DocumentSignature, SavedSignature, SignatureRequest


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
    signerTitle = serializers.CharField(required=False, allow_blank=True, default='', max_length=150)
    signatureType = serializers.ChoiceField(
        choices=['draw', 'upload', 'saved'],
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
            'documentHash',
            'isDocumentIntact',
            'notes',
            'signedAt',
        ]

    def get_isDocumentIntact(self, obj):
        return obj.is_document_intact()


class SignerOptionSerializer(serializers.Serializer):
    """Serialize active organization users eligible to receive signature requests."""

    id = serializers.IntegerField(read_only=True)
    username = serializers.CharField(read_only=True)
    fullName = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    department = serializers.SerializerMethodField()

    def get_fullName(self, obj):
        return obj.get_full_name().strip() or obj.username

    def get_role(self, obj):
        return _resolve_user_role(obj)

    def get_department(self, obj):
        profile = getattr(obj, 'profile', None)
        if profile and profile.department:
            return profile.department.name
        return None
