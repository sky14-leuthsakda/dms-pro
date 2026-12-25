from django.urls import path

from .v1.auth_views import (
    ChangePasswordAPIView,
    Disable2FAAPIView,
    LoginAPIView,
    LogoutAPIView,
    MeAPIView,
    MeAvatarAPIView,
    PasswordResetConfirmAPIView,
    PasswordResetRequestAPIView,
    RefreshTokenAPIView,
    Setup2FAAPIView,
    Verify2FAAPIView,
)
from .v1.document_views import (
    AuditLogListAPIView,
    DashboardSummaryAPIView,
    DocumentCategoryListAPIView,
    DocumentCommentCreateAPIView,
    DocumentCommentDeleteAPIView,
    DocumentDetailAPIView,
    DocumentFavoriteToggleAPIView,
    DocumentFileServeAPIView,
    DocumentListAPIView,
    DocumentRestoreAPIView,
    DocumentShareCreateAPIView,
    DocumentTagListAPIView,
    DocumentTrashListAPIView,
    DocumentUploadAPIView,
    DocumentVersionFileServeAPIView,
    TemplateDownloadAPIView,
    TemplateListAPIView,
)
from .v1.notification_views import (
    NotificationListAPIView,
    NotificationMarkAllReadAPIView,
    NotificationMarkReadAPIView,
    NotificationSSEStreamView,
)
from .v1.signature_views import (
    CertificatePDFDownloadAPIView,
    CertificateVerifyAPIView,
    DeclineSignatureRequestAPIView,
    OrganizationStampDetailAPIView,
    OrganizationStampImageAPIView,
    OrganizationStampListCreateAPIView,
    OrganizationStampPreviewAPIView,
    PendingSignatureListAPIView,
    PersonalSignatureDetailAPIView,
    PersonalSignatureImageAPIView,
    PersonalSignatureListCreateAPIView,
    SavedSignatureAPIView,
    SentSignatureListAPIView,
    SignatureRequestCreateAPIView,
    SignerDirectoryAPIView,
    SignSignatureRequestAPIView,
)
from .v1.views import (
    DebugOnlySpectacularAPIView,
    DebugOnlySpectacularRedocView,
    DebugOnlySpectacularSwaggerView,
    HealthCheckView,
)

urlpatterns = [
    path('health/', HealthCheckView.as_view(), name='api_v1_health'),
    path('schema/', DebugOnlySpectacularAPIView.as_view(), name='api_v1_schema'),
    path('docs/', DebugOnlySpectacularSwaggerView.as_view(url_name='api_v1_schema'), name='api_v1_docs'),
    path('redoc/', DebugOnlySpectacularRedocView.as_view(url_name='api_v1_schema'), name='api_v1_redoc'),

    # Authentication, 2FA & Self-Service Account
    path('auth/login/', LoginAPIView.as_view(), name='api_v1_auth_login'),
    path('auth/2fa/verify/', Verify2FAAPIView.as_view(), name='api_v1_auth_2fa_verify'),
    path('auth/2fa/setup/', Setup2FAAPIView.as_view(), name='api_v1_auth_2fa_setup'),
    path('auth/2fa/disable/', Disable2FAAPIView.as_view(), name='api_v1_auth_2fa_disable'),
    path('auth/refresh/', RefreshTokenAPIView.as_view(), name='api_v1_auth_refresh'),
    path('auth/logout/', LogoutAPIView.as_view(), name='api_v1_auth_logout'),
    path('auth/me/', MeAPIView.as_view(), name='api_v1_auth_me'),
    path('auth/me/avatar/', MeAvatarAPIView.as_view(), name='api_v1_auth_me_avatar'),
    path('auth/change-password/', ChangePasswordAPIView.as_view(), name='api_v1_auth_change_password'),
    path('auth/password-reset/', PasswordResetRequestAPIView.as_view(), name='api_v1_auth_password_reset'),
    path('auth/password-reset/confirm/', PasswordResetConfirmAPIView.as_view(), name='api_v1_auth_password_reset_confirm'),

    # Mobile Rich Home Dashboard Summary
    path('dashboard/summary/', DashboardSummaryAPIView.as_view(), name='api_v1_dashboard_summary'),

    # Documents, Categories, Tags, Trash & Audit Logs
    path('documents/', DocumentListAPIView.as_view(), name='api_v1_document_list'),
    path('documents/upload/', DocumentUploadAPIView.as_view(), name='api_v1_document_upload'),
    path('documents/categories/', DocumentCategoryListAPIView.as_view(), name='api_v1_document_categories'),
    path('documents/tags/', DocumentTagListAPIView.as_view(), name='api_v1_document_tags'),
    path('documents/trash/', DocumentTrashListAPIView.as_view(), name='api_v1_document_trash'),
    path('documents/comments/<int:comment_id>/', DocumentCommentDeleteAPIView.as_view(), name='api_v1_comment_delete'),
    path('documents/<int:pk>/', DocumentDetailAPIView.as_view(), name='api_v1_document_detail'),
    path('documents/<int:pk>/file/', DocumentFileServeAPIView.as_view(), name='api_v1_document_file'),
    path('documents/<int:pk>/versions/<int:version_id>/file/', DocumentVersionFileServeAPIView.as_view(), name='api_v1_document_version_file'),
    path('documents/<int:pk>/favorite/', DocumentFavoriteToggleAPIView.as_view(), name='api_v1_document_favorite'),
    path('documents/<int:pk>/comments/', DocumentCommentCreateAPIView.as_view(), name='api_v1_document_comments'),
    path('documents/<int:pk>/share/', DocumentShareCreateAPIView.as_view(), name='api_v1_document_share'),
    path('documents/<int:pk>/restore/', DocumentRestoreAPIView.as_view(), name='api_v1_document_restore'),
    path('documents/<int:pk>/signature-requests/', SignatureRequestCreateAPIView.as_view(), name='api_v1_signature_request_create'),

    # Organization Templates
    path('templates/', TemplateListAPIView.as_view(), name='api_v1_template_list'),
    path('templates/<int:pk>/download/', TemplateDownloadAPIView.as_view(), name='api_v1_template_download'),

    # Digital Signatures Workflow, Personal Signatures & Organization Stamps
    path('signatures/pending/', PendingSignatureListAPIView.as_view(), name='api_v1_signatures_pending'),
    path('signatures/sent/', SentSignatureListAPIView.as_view(), name='api_v1_signatures_sent'),
    path('signatures/signers/', SignerDirectoryAPIView.as_view(), name='api_v1_signatures_signers'),
    path('signatures/saved/', SavedSignatureAPIView.as_view(), name='api_v1_signatures_saved'),
    path('signatures/personal/', PersonalSignatureListCreateAPIView.as_view(), name='api_v1_personal_signature_list'),
    path('signatures/personal/<int:pk>/', PersonalSignatureDetailAPIView.as_view(), name='api_v1_personal_signature_detail'),
    path('signatures/personal/<int:pk>/image/', PersonalSignatureImageAPIView.as_view(), name='api_v1_personal_signature_image'),
    path('signatures/stamps/', OrganizationStampListCreateAPIView.as_view(), name='api_v1_stamp_list'),
    path('signatures/stamps/preview/', OrganizationStampPreviewAPIView.as_view(), name='api_v1_stamp_preview'),
    path('signatures/stamps/<int:pk>/', OrganizationStampDetailAPIView.as_view(), name='api_v1_stamp_detail'),
    path('signatures/stamps/<int:pk>/image/', OrganizationStampImageAPIView.as_view(), name='api_v1_stamp_image'),
    path('signatures/certificates/<str:certificate_id>/', CertificateVerifyAPIView.as_view(), name='api_v1_signature_certificate'),
    path('signatures/certificates/<str:certificate_id>/pdf/', CertificatePDFDownloadAPIView.as_view(), name='api_v1_signature_certificate_pdf'),
    path('signatures/<int:request_id>/sign/', SignSignatureRequestAPIView.as_view(), name='api_v1_signature_sign'),
    path('signatures/<int:request_id>/decline/', DeclineSignatureRequestAPIView.as_view(), name='api_v1_signature_decline'),

    # Audit Logs (Admin / Manager / CEO)
    path('audit-logs/', AuditLogListAPIView.as_view(), name='api_v1_audit_logs'),

    # Notifications & SSE Stream
    path('notifications/', NotificationListAPIView.as_view(), name='api_v1_notifications'),
    path('notifications/read-all/', NotificationMarkAllReadAPIView.as_view(), name='api_v1_notifications_read_all'),
    path('notifications/stream/', NotificationSSEStreamView.as_view(), name='api_v1_notifications_stream'),
    path('notifications/<int:pk>/read/', NotificationMarkReadAPIView.as_view(), name='api_v1_notification_read'),
]
