from django.contrib import admin
from .models import (
    Document, Category, Tag, DocumentVersion, AuditLog,
    DocumentFavorite, DocumentComment, DocumentShare, DocumentTemplate, Notification
)


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = ('title', 'category', 'department', 'status', 'confidentiality', 'uploaded_by', 'file_size', 'download_count', 'is_deleted', 'created_at')
    list_filter = ('status', 'confidentiality', 'department', 'category', 'is_deleted', 'created_at')
    search_fields = ('title', 'description', 'extracted_text', 'uploaded_by__username')


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'icon', 'color', 'created_at')
    search_fields = ('name',)


@admin.register(Tag)
class TagAdmin(admin.ModelAdmin):
    list_display = ('name', 'color', 'created_at')
    search_fields = ('name',)


@admin.register(DocumentVersion)
class DocumentVersionAdmin(admin.ModelAdmin):
    list_display = ('document', 'version_number', 'edited_by', 'created_at')


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ('created_at', 'user', 'action', 'document', 'ip_address')
    list_filter = ('action', 'created_at')
    search_fields = ('user__username', 'description', 'document__title', 'ip_address')


@admin.register(DocumentFavorite)
class DocumentFavoriteAdmin(admin.ModelAdmin):
    list_display = ('user', 'document', 'created_at')


@admin.register(DocumentComment)
class DocumentCommentAdmin(admin.ModelAdmin):
    list_display = ('document', 'user', 'created_at')


@admin.register(DocumentShare)
class DocumentShareAdmin(admin.ModelAdmin):
    list_display = ('document', 'token', 'created_by', 'allow_download', 'expires_at', 'created_at')


@admin.register(DocumentTemplate)
class DocumentTemplateAdmin(admin.ModelAdmin):
    list_display = ('title', 'category', 'department', 'is_active', 'created_by', 'updated_at')
    list_filter = ('is_active', 'department', 'category')
    search_fields = ('title', 'description')


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ('recipient', 'notification_type', 'title', 'is_read', 'created_at')
    list_filter = ('notification_type', 'is_read', 'created_at')
    search_fields = ('recipient__username', 'title', 'message')