from django.contrib import admin
from .models import SavedSignature, DocumentSignature, SignatureRequest


@admin.register(SavedSignature)
class SavedSignatureAdmin(admin.ModelAdmin):
    list_display = ('user', 'title', 'created_at')
    search_fields = ('user__username', 'title')


@admin.register(DocumentSignature)
class DocumentSignatureAdmin(admin.ModelAdmin):
    list_display = ('certificate_id', 'document', 'signer', 'signer_title', 'signature_type', 'signed_at', 'ip_address')
    list_filter = ('signature_type', 'signed_at')
    search_fields = ('certificate_id', 'document__title', 'signer__username', 'signer_title')


@admin.register(SignatureRequest)
class SignatureRequestAdmin(admin.ModelAdmin):
    list_display = ('document', 'requester', 'assigned_to', 'status', 'created_at', 'completed_at')
    list_filter = ('status', 'created_at')
    search_fields = ('document__title', 'requester__username', 'assigned_to__username')
