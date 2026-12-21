from typing import Any, Optional

from rest_framework import serializers

from documents import policies
from documents.models import (
    AuditLog,
    Category,
    Document,
    DocumentComment,
    DocumentTemplate,
    DocumentVersion,
    Tag,
)


def _format_bytes(size):
    """Format a byte count into a human-readable B/KB/MB label."""
    size = size or 0
    if size < 1024:
        return f'{size} B'
    if size < 1024 * 1024:
        return f'{round(size / 1024, 1)} KB'
    return f'{round(size / (1024 * 1024), 2)} MB'


class DocumentAuthorSerializer(serializers.Serializer):
    """Compact author representation embedded in document and comment responses."""

    id = serializers.IntegerField(read_only=True)
    username = serializers.CharField(read_only=True)
    fullName = serializers.SerializerMethodField()

    def get_fullName(self, obj) -> str:
        return obj.get_full_name().strip() or obj.username


class CategorySerializer(serializers.ModelSerializer):
    """Serialize document category metadata with user-scoped document count."""

    docCount = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ['id', 'name', 'description', 'icon', 'color', 'docCount']

    def get_docCount(self, obj) -> int:
        counts_map = self.context.get('category_counts')
        if counts_map is not None:
            return counts_map.get(obj.pk, 0)
        return getattr(obj, 'doc_count', 0)


class TagSerializer(serializers.ModelSerializer):
    """Serialize tag metadata with user-scoped document count."""

    docCount = serializers.SerializerMethodField()

    class Meta:
        model = Tag
        fields = ['id', 'name', 'color', 'docCount']

    def get_docCount(self, obj) -> int:
        counts_map = self.context.get('tag_counts')
        if counts_map is not None:
            return counts_map.get(obj.pk, 0)
        return getattr(obj, 'doc_count', 0)


class DocumentVersionSerializer(serializers.ModelSerializer):
    """Serialize historical document version snapshots."""

    versionNumber = serializers.IntegerField(source='version_number', read_only=True)
    fileName = serializers.SerializerMethodField()
    fileSize = serializers.SerializerMethodField()
    editedBy = DocumentAuthorSerializer(source='edited_by', read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = DocumentVersion
        fields = ['id', 'versionNumber', 'fileName', 'fileSize', 'note', 'editedBy', 'createdAt']

    def get_fileName(self, obj) -> str:
        return obj.filename()

    def get_fileSize(self, obj) -> str:
        return obj.human_file_size()


class DocumentCommentSerializer(serializers.ModelSerializer):
    """Serialize internal comments on a document."""

    user = DocumentAuthorSerializer(read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = DocumentComment
        fields = ['id', 'user', 'comment', 'createdAt']


class DocumentSummarySerializer(serializers.ModelSerializer):
    """Serialize document items for paginated lists with server-computed flags."""

    fileName = serializers.SerializerMethodField()
    fileSize = serializers.SerializerMethodField()
    fileSizeBytes = serializers.IntegerField(source='file_size', read_only=True)
    fileExtension = serializers.SerializerMethodField()
    isPreviewable = serializers.SerializerMethodField()
    statusDisplay = serializers.CharField(source='get_status_display', read_only=True)
    confidentialityDisplay = serializers.CharField(source='get_confidentiality_display', read_only=True)
    category = CategorySerializer(read_only=True)
    department = serializers.SerializerMethodField()
    tags = TagSerializer(many=True, read_only=True)
    author = DocumentAuthorSerializer(source='uploaded_by', read_only=True)
    isFavorite = serializers.SerializerMethodField()
    requiresSignature = serializers.SerializerMethodField()
    viewCount = serializers.IntegerField(source='view_count', read_only=True)
    downloadCount = serializers.IntegerField(source='download_count', read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    updatedAt = serializers.DateTimeField(source='updated_at', read_only=True)

    class Meta:
        model = Document
        fields = [
            'id',
            'title',
            'description',
            'fileName',
            'fileSize',
            'fileSizeBytes',
            'fileExtension',
            'isPreviewable',
            'status',
            'statusDisplay',
            'confidentiality',
            'confidentialityDisplay',
            'category',
            'department',
            'tags',
            'author',
            'isFavorite',
            'requiresSignature',
            'viewCount',
            'downloadCount',
            'createdAt',
            'updatedAt',
        ]

    def get_fileName(self, obj) -> str:
        return obj.filename()

    def get_fileSize(self, obj) -> str:
        return obj.human_file_size()

    def get_fileExtension(self, obj) -> str:
        return obj.file_extension()

    def get_isPreviewable(self, obj) -> bool:
        return obj.is_previewable()

    def get_department(self, obj) -> Optional[dict[str, Any]]:
        if obj.department:
            return {'id': obj.department_id, 'name': obj.department.name, 'code': obj.department.code}
        return None

    def get_isFavorite(self, obj) -> bool:
        fav_ids = self.context.get('favorite_ids')
        if fav_ids is not None:
            return obj.pk in fav_ids
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.favorited_by.filter(user=request.user).exists()
        return False

    def get_requiresSignature(self, obj) -> bool:
        pending_ids = self.context.get('pending_signature_doc_ids')
        if pending_ids is not None:
            return obj.pk in pending_ids
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.signature_requests.filter(assigned_to=request.user, status='pending').exists()
        return False


class DocumentDetailSerializer(DocumentSummarySerializer):
    """Detailed document payload including versions, comments, and server-side RBAC flags."""

    versions = DocumentVersionSerializer(many=True, read_only=True)
    comments = DocumentCommentSerializer(many=True, read_only=True)
    canEdit = serializers.SerializerMethodField()
    canDelete = serializers.SerializerMethodField()
    canShare = serializers.SerializerMethodField()

    class Meta(DocumentSummarySerializer.Meta):
        fields = DocumentSummarySerializer.Meta.fields + [
            'versions',
            'comments',
            'canEdit',
            'canDelete',
            'canShare',
        ]

    def get_canEdit(self, obj) -> bool:
        request = self.context.get('request')
        return bool(request and policies.can_edit_document(request.user, obj))

    def get_canDelete(self, obj) -> bool:
        request = self.context.get('request')
        return bool(request and policies.can_edit_document(request.user, obj))

    def get_canShare(self, obj) -> bool:
        request = self.context.get('request')
        return bool(request and policies.can_share_document(request.user, obj))


class DocumentCommentCreateSerializer(serializers.Serializer):
    """Validate incoming document comment payload."""

    comment = serializers.CharField(required=True, allow_blank=False, trim_whitespace=True)


class DocumentShareCreateSerializer(serializers.Serializer):
    """Validate external share link creation options."""

    allowDownload = serializers.BooleanField(required=False, default=False)
    expiresInDays = serializers.IntegerField(required=False, min_value=1, max_value=365, allow_null=True, default=7)


class DocumentTemplateSerializer(serializers.ModelSerializer):
    """Serialize active organization/department document templates."""

    fileName = serializers.SerializerMethodField()
    fileExtension = serializers.SerializerMethodField()
    fileSize = serializers.SerializerMethodField()
    fileSizeBytes = serializers.IntegerField(source='file_size', read_only=True)
    category = CategorySerializer(read_only=True)
    department = serializers.SerializerMethodField()
    updatedAt = serializers.DateTimeField(source='updated_at', read_only=True)

    class Meta:
        model = DocumentTemplate
        fields = [
            'id',
            'title',
            'description',
            'fileName',
            'fileExtension',
            'fileSize',
            'fileSizeBytes',
            'category',
            'department',
            'updatedAt',
        ]

    def get_fileName(self, obj) -> str:
        return obj.filename()

    def get_fileExtension(self, obj) -> str:
        return obj.file_extension()

    def get_fileSize(self, obj) -> str:
        return _format_bytes(obj.file_size)

    def get_department(self, obj) -> Optional[dict[str, Any]]:
        if obj.department:
            return {'id': obj.department_id, 'name': obj.department.name, 'code': obj.department.code}
        return None


class AuditLogSerializer(serializers.ModelSerializer):
    """Serialize enterprise audit log entries for Admin, Manager, and CEO monitoring."""

    user = DocumentAuthorSerializer(read_only=True)
    actionDisplay = serializers.CharField(source='get_action_display', read_only=True)
    documentId = serializers.IntegerField(source='document_id', read_only=True)
    documentTitle = serializers.CharField(source='document.title', read_only=True, default=None)
    ipAddress = serializers.IPAddressField(source='ip_address', read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            'id',
            'user',
            'action',
            'actionDisplay',
            'documentId',
            'documentTitle',
            'description',
            'ipAddress',
            'createdAt',
        ]
