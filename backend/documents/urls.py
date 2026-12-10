from django.urls import path
from . import views

urlpatterns = [
    # Document Core
    path('', views.document_list, name='document_list'),
    path('detail/<int:pk>/', views.document_detail, name='document_detail'),
    path('upload/', views.document_upload, name='document_upload'),
    path('edit/<int:pk>/', views.document_edit, name='document_edit'),
    path('delete/<int:pk>/', views.document_delete, name='document_delete'),
    path('restore/<int:pk>/', views.document_restore, name='document_restore'),
    path('perm-delete/<int:pk>/', views.document_permanent_delete, name='document_permanent_delete'),
    path('file/<int:pk>/', views.document_serve, name='document_serve'),

    # Trash & Bulk Actions
    path('trash/', views.trash_list, name='trash_list'),
    path('trash/empty/', views.empty_trash, name='empty_trash'),
    path('favorite/<int:pk>/', views.toggle_favorite, name='toggle_favorite'),
    path('bulk-actions/', views.bulk_document_actions, name='bulk_document_actions'),

    # Versions
    path('versions/<int:pk>/', views.document_versions, name='document_versions'),
    path('version-file/<int:pk>/', views.version_serve, name='version_serve'),

    # Comments & Public Sharing
    path('comment/<int:pk>/', views.document_comment_create, name='document_comment_create'),
    path('comment/delete/<int:comment_id>/', views.document_comment_delete, name='document_comment_delete'),
    path('share/<int:pk>/', views.document_share_create, name='document_share_create'),
    path('s/<str:token>/', views.document_shared_view, name='document_shared_view'),
    path('s/<str:token>/file/', views.shared_file_serve, name='shared_file_serve'),

    # Categories & Tags Management
    path('categories/', views.category_list, name='category_list'),
    path('categories/edit/<int:pk>/', views.category_edit, name='category_edit'),
    path('categories/delete/<int:pk>/', views.category_delete, name='category_delete'),
    path('tags/', views.tag_list, name='tag_list'),
    path('tags/delete/<int:pk>/', views.tag_delete, name='tag_delete'),

    # Dashboard & Analytics
    path('dashboard/', views.dashboard, name='dashboard'),
    path('api/dashboard/metrics/', views.dashboard_metrics_api, name='dashboard_metrics_api'),
    path('audit-log/', views.audit_log_list, name='audit_log_list'),
    path('audit-log/export-csv/', views.audit_log_export_csv, name='audit_log_export_csv'),

    # Command Palette API
    path('api/quick-search/', views.quick_search_api, name='quick_search_api'),
]