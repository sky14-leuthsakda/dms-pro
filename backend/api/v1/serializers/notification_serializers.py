from rest_framework import serializers

from api.v1.serializers.document_serializers import DocumentAuthorSerializer
from documents.models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    """Serialize in-app and SSE notifications for Mobile and Web clients."""

    type = serializers.CharField(source='notification_type', read_only=True)
    typeDisplay = serializers.CharField(source='get_notification_type_display', read_only=True)
    actor = DocumentAuthorSerializer(read_only=True)
    documentId = serializers.IntegerField(source='document_id', read_only=True)
    documentTitle = serializers.CharField(source='document.title', read_only=True, default=None)
    isRead = serializers.BooleanField(source='is_read', read_only=True)
    readAt = serializers.DateTimeField(source='read_at', read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = Notification
        fields = [
            'id',
            'type',
            'typeDisplay',
            'title',
            'message',
            'actor',
            'documentId',
            'documentTitle',
            'isRead',
            'readAt',
            'createdAt',
        ]
