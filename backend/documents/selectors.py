from datetime import timedelta
from django.contrib.auth.models import User
from django.db.models import Q, Sum, Count
from django.utils import timezone
from .models import (
    Document, AuditLog, Category, Tag, DocumentVersion,
    DocumentFavorite, DocumentComment, DocumentShare, DocumentTemplate, Notification
)
from . import policies


def get_document_by_id(pk, include_deleted=False, user=None):
    """Fetch a Document by primary key, optionally scoped to the requesting user."""
    qs = Document.objects.all() if include_deleted else Document.objects.filter(is_deleted=False)
    document = qs.filter(pk=pk).first()
    if document and user is not None and not policies.can_view_document(user, document):
        return None
    return document


def get_document_detail(pk, user=None):
    """Fetch a Document with related objects for the detail view, scoped to user when provided."""
    document = Document.objects.select_related(
        'category', 'department', 'uploaded_by'
    ).prefetch_related(
        'tags', 'versions', 'comments__user', 'shares', 'signatures__signer'
    ).filter(pk=pk, is_deleted=False).first()
    if document and user is not None and not policies.can_view_document(user, document):
        return None
    return document


def get_user_favorite_ids(user):
    """Return the set of permitted Document IDs favorited by the user."""
    if not user.is_authenticated:
        return set()
    scoped_docs = policies.scope_documents_for_user(user)
    return set(
        DocumentFavorite.objects.filter(
            user=user, document__in=scoped_docs
        ).values_list('document_id', flat=True)
    )


def get_document_tab_counts(user):
    """Return document counts per tab scoped to the user's visible spaces."""
    scoped_docs = policies.scope_documents_for_user(user)
    all_count = scoped_docs.count()
    trash_count = get_trash_documents(user).count() if user.is_authenticated else 0

    if user.is_authenticated:
        favorites_count = DocumentFavorite.objects.filter(
            user=user, document__in=scoped_docs
        ).count()
        my_docs_count = scoped_docs.filter(uploaded_by=user).count()
    else:
        favorites_count = 0
        my_docs_count = 0

    return {
        'all_count': all_count,
        'favorites_count': favorites_count,
        'my_docs_count': my_docs_count,
        'trash_count': trash_count,
    }


def filter_documents(user, query='', category_id='', status_filter='',
                     confidentiality_filter='', tag_id='', file_type='',
                     sort='newest', tab='all'):
    """Query selector for filtering and searching documents within the user's permitted spaces."""
    base_qs = Document.objects.filter(
        is_deleted=False
    ).select_related('category', 'department', 'uploaded_by').prefetch_related('tags')
    documents = policies.scope_documents_for_user(user, base_qs)

    # Tab Filters
    if tab == 'favorites' and user.is_authenticated:
        fav_ids = DocumentFavorite.objects.filter(user=user).values_list('document_id', flat=True)
        documents = documents.filter(id__in=fav_ids)
    elif tab == 'my_docs' and user.is_authenticated:
        documents = documents.filter(uploaded_by=user)
    elif tab == 'recent':
        documents = documents.filter(created_at__gte=timezone.now() - timedelta(days=7))

    # Text Search Filter
    if query:
        documents = documents.filter(
            Q(title__icontains=query) |
            Q(description__icontains=query) |
            Q(extracted_text__icontains=query) |
            Q(tags__name__icontains=query) |
            Q(uploaded_by__username__icontains=query)
        ).distinct()

    # Filters
    if category_id:
        documents = documents.filter(category_id=category_id)
    if status_filter:
        documents = documents.filter(status=status_filter)
    if confidentiality_filter:
        documents = documents.filter(confidentiality=confidentiality_filter)
    if tag_id:
        documents = documents.filter(tags__id=tag_id)

    # File Type Filter
    if file_type == 'pdf':
        documents = documents.filter(file__iendswith='.pdf')
    elif file_type == 'image':
        documents = documents.filter(
            Q(file__iendswith='.jpg') | Q(file__iendswith='.jpeg') | Q(file__iendswith='.png')
        )
    elif file_type == 'word':
        documents = documents.filter(
            Q(file__iendswith='.doc') | Q(file__iendswith='.docx')
        )
    elif file_type == 'excel':
        documents = documents.filter(
            Q(file__iendswith='.xls') | Q(file__iendswith='.xlsx')
        )
    elif file_type == 'powerpoint':
        documents = documents.filter(
            Q(file__iendswith='.ppt') | Q(file__iendswith='.pptx')
        )

    # Sorting
    if sort == 'oldest':
        documents = documents.order_by('created_at')
    elif sort == 'title_asc':
        documents = documents.order_by('title')
    elif sort == 'title_desc':
        documents = documents.order_by('-title')
    elif sort == 'size_desc':
        documents = documents.order_by('-file_size')
    elif sort == 'size_asc':
        documents = documents.order_by('file_size')
    elif sort == 'downloads':
        documents = documents.order_by('-download_count')
    else:  # newest
        documents = documents.order_by('-created_at')

    return documents


def get_trash_documents(user):
    """ດຶງເອກະສານໃນຖັງຂີ້ເຫຍື້ອ"""
    if user.is_staff or user.is_superuser:
        return Document.objects.filter(is_deleted=True).order_by('-deleted_at')
    return Document.objects.filter(is_deleted=True, uploaded_by=user).order_by('-deleted_at')


def get_categories_with_counts():
    """ດຶງ Categories ພ້ອມຈຳນວນເອກະສານ"""
    return Category.objects.annotate(
        doc_count=Count('documents', filter=Q(documents__is_deleted=False))
    ).order_by('name')


def get_tags_with_counts():
    """ດຶງ Tags ພ້ອມຈຳນວນເອກະສານ"""
    return Tag.objects.annotate(
        doc_count=Count('documents', filter=Q(documents__is_deleted=False))
    ).order_by('name')


def get_document_version_by_id(pk):
    """ດຶງ DocumentVersion ຕາມ ID"""
    return DocumentVersion.objects.filter(pk=pk).first()


def get_document_comment_by_id(comment_id):
    """ດຶງ DocumentComment ຕາມ ID"""
    return DocumentComment.objects.select_related('document', 'user').filter(pk=comment_id).first()


def get_share_by_token(token):
    """ດຶງ Share Record ຕາມ Token ພ້ອມ Document relation"""
    return DocumentShare.objects.select_related('document').filter(token=token).first()


def get_audit_logs(action_filter='', user_filter='', search=''):
    """ດຶງ Audit Logs ຕາມເງື່ອນໄຂ Filter"""
    logs = AuditLog.objects.select_related('user', 'document').order_by('-created_at')
    if action_filter:
        logs = logs.filter(action=action_filter)
    if user_filter:
        logs = logs.filter(user__id=user_filter)
    if search:
        logs = logs.filter(
            Q(description__icontains=search) |
            Q(ip_address__icontains=search) |
            Q(user__username__icontains=search)
        )
    return logs


def get_quick_search_results(query, user=None):
    """Return quick-search matches for the command palette scoped to the user."""
    if not query:
        return {'documents': [], 'categories': []}

    base_qs = policies.scope_documents_for_user(user) if user is not None else Document.objects.filter(is_deleted=False)
    docs = base_qs.filter(
        Q(title__icontains=query) | Q(extracted_text__icontains=query) | Q(tags__name__icontains=query)
    ).distinct()[:6]

    categories = Category.objects.filter(name__icontains=query)[:4]
    return {'documents': docs, 'categories': categories}


def get_templates_for_user(user, category_id='', query=''):
    """Return active DocumentTemplate queryset scoped to the user's spaces."""
    qs = policies.scope_templates_for_user(
        user,
        DocumentTemplate.objects.filter(is_active=True).select_related('category', 'department', 'created_by'),
    )
    if category_id:
        qs = qs.filter(category_id=category_id)
    if query:
        qs = qs.filter(Q(title__icontains=query) | Q(description__icontains=query))
    return qs


def get_template_by_id(pk, user=None):
    """Fetch an active DocumentTemplate by ID, verifying Space Scope when user is provided."""
    template = DocumentTemplate.objects.select_related(
        'category', 'department', 'created_by'
    ).filter(pk=pk, is_active=True).first()
    if template and user is not None and not policies.can_view_template(user, template):
        return None
    return template


def get_user_notifications(user, unread_only=False):
    """Return notifications belonging to the given user."""
    qs = Notification.objects.filter(recipient=user).select_related('actor', 'document')
    if unread_only:
        qs = qs.filter(is_read=False)
    return qs


def get_unread_notification_count(user):
    """Return the unread notification count for the given user."""
    if not user or not user.is_authenticated:
        return 0
    return Notification.objects.filter(recipient=user, is_read=False).count()


def get_notifications_since_id(user, last_id=0):
    """Return notifications newer than last_id ordered oldest-first for SSE replay."""
    return Notification.objects.filter(
        recipient=user,
        pk__gt=last_id,
    ).select_related('actor', 'document').order_by('pk')


def _month_start(value, offset=0):
    """ຄຳນວນວັນເລີ່ມຕົ້ນຂອງເດືອນຕາມຈຳນວນເດືອນທີ່ເລື່ອນ."""
    month_index = value.year * 12 + value.month - 1 + offset
    year, month_index = divmod(month_index, 12)
    return value.replace(
        year=year,
        month=month_index + 1,
        day=1,
        hour=0,
        minute=0,
        second=0,
        microsecond=0,
    )


def get_dashboard_metrics():
    """ຄິດໄລ່ສະຖິຕິ KPI ສຳລັບໜ້າ Dashboard"""
    now = timezone.localtime()
    active_documents = Document.objects.filter(is_deleted=False)
    total_documents = active_documents.count()
    total_users = User.objects.count()
    total_categories = Category.objects.count()
    total_tags = Tag.objects.count()

    total_bytes = active_documents.aggregate(total=Sum('file_size'))['total'] or 0
    if total_bytes < 1024 * 1024:
        storage_formatted = f"{round(total_bytes / 1024, 1)} KB"
    elif total_bytes < 1024 * 1024 * 1024:
        storage_formatted = f"{round(total_bytes / (1024 * 1024), 2)} MB"
    else:
        storage_formatted = f"{round(total_bytes / (1024 * 1024 * 1024), 2)} GB"

    quota_bytes = 1024 * 1024 * 1024  # 1 GB
    storage_percentage = min(round((total_bytes / quota_bytes) * 100, 1), 100)

    this_month_start = _month_start(now)
    next_month_start = _month_start(now, 1)
    last_month_start = _month_start(now, -1)
    uploads_this_month = active_documents.filter(
        created_at__gte=this_month_start,
        created_at__lt=next_month_start,
    ).count()
    uploads_last_month = active_documents.filter(
        created_at__gte=last_month_start,
        created_at__lt=this_month_start,
    ).count()

    recent_documents = Document.objects.filter(
        is_deleted=False
    ).select_related('category', 'uploaded_by').order_by('-created_at')[:6]
    recent_logs = AuditLog.objects.select_related('user').order_by('-created_at')[:6]

    # File Type Distribution
    type_counts = {
        'PDF': 0,
        'ເອກະສານຂໍ້ຄວາມ': 0,
        'ຕາຕະລາງ': 0,
        'ຮູບພາບ': 0,
        'ງານນຳສະເໜີ': 0,
        'ອື່ນໆ': 0,
    }
    for doc in active_documents.only('file'):
        ext = doc.file_extension()
        if ext == '.pdf':
            type_counts['PDF'] += 1
        elif ext in ['.doc', '.docx']:
            type_counts['ເອກະສານຂໍ້ຄວາມ'] += 1
        elif ext in ['.xls', '.xlsx']:
            type_counts['ຕາຕະລາງ'] += 1
        elif ext in ['.jpg', '.jpeg', '.png']:
            type_counts['ຮູບພາບ'] += 1
        elif ext in ['.ppt', '.pptx']:
            type_counts['ງານນຳສະເໜີ'] += 1
        else:
            type_counts['ອື່ນໆ'] += 1

    # Monthly trends (Past 6 months)
    monthly_labels = []
    monthly_data = []
    for months_ago in range(5, -1, -1):
        month_start = _month_start(now, -months_ago)
        month_end = _month_start(now, -months_ago + 1)
        month_name = month_start.strftime('%m/%Y')
        count = active_documents.filter(
            created_at__gte=month_start,
            created_at__lt=month_end,
        ).count()
        monthly_labels.append(month_name)
        monthly_data.append(count)

    return {
        'total_documents': total_documents,
        'total_users': total_users,
        'total_categories': total_categories,
        'total_tags': total_tags,
        'storage_formatted': storage_formatted,
        'storage_percentage': storage_percentage,
        'uploads_this_month': uploads_this_month,
        'uploads_last_month': uploads_last_month,
        'recent_documents': recent_documents,
        'recent_logs': recent_logs,
        'file_type_labels': [k for k, v in type_counts.items() if v > 0],
        'file_type_data': [count for count in type_counts.values() if count > 0],
        'monthly_labels': monthly_labels,
        'monthly_data': monthly_data,
    }
