"""
Documents Views Package
Re-exports all modular views for clean routing and backward compatibility.
"""
from .document_views import (
    document_list,
    document_detail,
    document_upload,
    document_edit,
    document_delete,
    document_restore,
    document_permanent_delete,
    document_serve,
    trash_list,
    empty_trash,
    toggle_favorite,
    bulk_document_actions,
)
from .version_views import (
    document_versions,
    version_serve,
)
from .comment_views import (
    document_comment_create,
    document_comment_delete,
)
from .share_views import (
    document_share_create,
    document_shared_view,
    shared_file_serve,
)
from .taxonomy_views import (
    category_list,
    category_edit,
    category_delete,
    tag_list,
    tag_delete,
)
from .analytics_views import (
    dashboard,
    dashboard_metrics_api,
    audit_log_list,
    audit_log_export_csv,
    quick_search_api,
)

__all__ = [
    'document_list',
    'document_detail',
    'document_upload',
    'document_edit',
    'document_delete',
    'document_restore',
    'document_permanent_delete',
    'document_serve',
    'trash_list',
    'empty_trash',
    'toggle_favorite',
    'bulk_document_actions',
    'document_versions',
    'version_serve',
    'document_comment_create',
    'document_comment_delete',
    'document_share_create',
    'document_shared_view',
    'shared_file_serve',
    'category_list',
    'category_edit',
    'category_delete',
    'tag_list',
    'tag_delete',
    'dashboard',
    'dashboard_metrics_api',
    'audit_log_list',
    'audit_log_export_csv',
    'quick_search_api',
]
