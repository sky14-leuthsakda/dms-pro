from datetime import timedelta
from django.contrib.auth.models import User
from django.db.models import Q, Sum, Count
from django.utils import timezone
from .models import (
    Document, AuditLog, Category, Tag, DocumentVersion,
    DocumentFavorite, DocumentComment, DocumentShare
)


def get_document_by_id(pk, include_deleted=False):
    """ດຶງ Document ຕາມ Primary Key"""
    qs = Document.objects.all() if include_deleted else Document.objects.filter(is_deleted=False)
    return qs.filter(pk=pk).first()


def get_document_detail(pk):
    """ດຶງ Document ພ້ອມ Relations ສຳລັບໜ້າ Detail"""
    return Document.objects.select_related(
        'category', 'uploaded_by'
    ).prefetch_related(
        'tags', 'versions', 'comments__user', 'shares', 'signatures__signer'
    ).filter(pk=pk, is_deleted=False).first()


def get_user_favorite_ids(user):
    """ດຶງ ID ເອກະສານທັງໝົດທີ່ User ຕິດດາວໄວ້"""
    if not user.is_authenticated:
        return set()
    return set(
        DocumentFavorite.objects.filter(
            user=user, document__is_deleted=False
        ).values_list('document_id', flat=True)
    )


def get_document_tab_counts(user):
    """ນັບຈຳນວນເອກະສານແຕ່ລະ Tab (All, Favorites, My Docs, Trash)"""
    all_count = Document.objects.filter(is_deleted=False).count()
    trash_count = Document.objects.filter(is_deleted=True).count()

    if user.is_authenticated:
        favorites_count = DocumentFavorite.objects.filter(
            user=user, document__is_deleted=False
        ).count()
        my_docs_count = Document.objects.filter(
            is_deleted=False, uploaded_by=user
        ).count()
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
    """
    Query Selector ສຳລັບກອງ ແລະ ຄົ້ນຫາເອກະສານ
    """
    documents = Document.objects.filter(
        is_deleted=False
    ).select_related('category', 'uploaded_by').prefetch_related('tags')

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


def get_quick_search_results(query):
    """ດຶງຜົນການຄົ້ນຫາສຳລັບ Command Palette Global Search"""
    if not query:
        return {'documents': [], 'categories': []}

    docs = Document.objects.filter(is_deleted=False).filter(
        Q(title__icontains=query) | Q(extracted_text__icontains=query) | Q(tags__name__icontains=query)
    ).distinct()[:6]

    categories = Category.objects.filter(name__icontains=query)[:4]
    return {'documents': docs, 'categories': categories}


def get_dashboard_metrics():
    """ຄິດໄລ່ສະຖິຕິ KPI ສຳລັບໜ້າ Dashboard"""
    now = timezone.now()
    total_documents = Document.objects.filter(is_deleted=False).count()
    total_users = User.objects.count()
    total_categories = Category.objects.count()
    total_tags = Tag.objects.count()

    total_bytes = Document.objects.filter(is_deleted=False).aggregate(total=Sum('file_size'))['total'] or 0
    if total_bytes < 1024 * 1024:
        storage_formatted = f"{round(total_bytes / 1024, 1)} KB"
    elif total_bytes < 1024 * 1024 * 1024:
        storage_formatted = f"{round(total_bytes / (1024 * 1024), 2)} MB"
    else:
        storage_formatted = f"{round(total_bytes / (1024 * 1024 * 1024), 2)} GB"

    quota_bytes = 1024 * 1024 * 1024  # 1 GB
    storage_percentage = min(round((total_bytes / quota_bytes) * 100, 1), 100)

    this_month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    last_month_end = this_month_start - timedelta(seconds=1)
    last_month_start = last_month_end.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    uploads_this_month = Document.objects.filter(is_deleted=False, created_at__gte=this_month_start).count()
    uploads_last_month = Document.objects.filter(
        is_deleted=False, created_at__range=(last_month_start, last_month_end)
    ).count()

    recent_documents = Document.objects.filter(
        is_deleted=False
    ).select_related('category', 'uploaded_by').order_by('-created_at')[:6]
    recent_logs = AuditLog.objects.select_related('user').order_by('-created_at')[:6]

    categories = Category.objects.annotate(
        count=Count('documents', filter=Q(documents__is_deleted=False))
    ).filter(count__gt=0).order_by('-count')[:8]

    # File Type Distribution
    all_docs = Document.objects.filter(is_deleted=False).only('file')
    type_counts = {
        'PDF': 0,
        'ເອກະສານຂໍ້ຄວາມ': 0,
        'ຕາຕະລາງ': 0,
        'ຮູບພາບ': 0,
        'ງານນຳສະເໜີ': 0,
        'ອື່ນໆ': 0,
    }
    for doc in all_docs:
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
    for i in range(5, -1, -1):
        target_month_date = now - timedelta(days=i * 30)
        m_start = target_month_date.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        if target_month_date.month == 12:
            m_end = target_month_date.replace(year=target_month_date.year + 1, month=1, day=1) - timedelta(seconds=1)
        else:
            m_end = target_month_date.replace(month=target_month_date.month + 1, day=1) - timedelta(seconds=1)

        month_name = m_start.strftime('%m/%Y')
        count = Document.objects.filter(created_at__range=(m_start, m_end)).count()
        monthly_labels.append(month_name)
        monthly_data.append(count)

    action_counts = AuditLog.objects.values('action').annotate(total=Count('id')).order_by('-total')
    action_dict = dict(AuditLog.ACTION_CHOICES)
    action_labels = [action_dict.get(a['action'], a['action']) for a in action_counts[:6]]
    action_data = [a['total'] for a in action_counts[:6]]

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
        'cat_labels': [c.name for c in categories],
        'cat_data': [c.count for c in categories],
        'cat_colors': [c.color or '#3b82f6' for c in categories],
        'file_type_labels': [k for k, v in type_counts.items() if v > 0],
        'file_type_data': [v for k, v in type_counts.items() if v > 0],
        'monthly_labels': monthly_labels,
        'monthly_data': monthly_data,
        'action_labels': action_labels,
        'action_data': action_data,
    }
