import csv
from django.core.exceptions import PermissionDenied
from django.shortcuts import render
from django.contrib.auth.decorators import login_required
from django.contrib.auth.models import User
from django.core.paginator import Paginator
from django.http import HttpResponse, JsonResponse
from django.urls import reverse
from django.utils import timezone

from accounts.services import auth_service
from ..models import AuditLog
from .. import policies, selectors


@login_required(login_url='/login/')
def dashboard(request):
    """ໜ້າ Dashboard ສະແດງ Metrics, Storage Quota ແລະ Charts"""
    if not auth_service.can_access_dashboard(request.user):
        raise PermissionDenied
    metrics = selectors.get_dashboard_metrics()
    return render(request, 'documents/dashboard.html', metrics)


def dashboard_metrics_api(request):
    """ສົ່ງຂໍ້ມູນ Dashboard ສຳລັບການອັບເດດແບບບໍ່ reload."""
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'ກະລຸນາເຂົ້າສູ່ລະບົບ'}, status=401)
    if not auth_service.can_access_dashboard(request.user):
        return JsonResponse({'error': 'ທ່ານບໍ່ມີສິດເບິ່ງຂໍ້ມູນນີ້'}, status=403)

    metrics = selectors.get_dashboard_metrics()
    payload = {
        'total_documents': metrics['total_documents'],
        'total_users': metrics['total_users'],
        'total_categories': metrics['total_categories'],
        'total_tags': metrics['total_tags'],
        'storage_formatted': metrics['storage_formatted'],
        'storage_percentage': metrics['storage_percentage'],
        'uploads_this_month': metrics['uploads_this_month'],
        'uploads_last_month': metrics['uploads_last_month'],
        'monthly_labels': metrics['monthly_labels'],
        'monthly_data': metrics['monthly_data'],
        'file_type_labels': metrics['file_type_labels'],
        'file_type_data': metrics['file_type_data'],
        'recent_documents': [
            {
                'id': document.pk,
                'title': document.title,
                'file_icon': document.file_icon(),
                'category': document.category.name if document.category else 'ບໍ່ມີໝວດໝູ່',
                'human_file_size': document.human_file_size(),
                'created_at': timezone.localtime(document.created_at).strftime('%d/%m/%Y %H:%M'),
                'file_extension': document.file_extension(),
                'is_previewable': document.is_previewable(),
                'detail_url': reverse('document_detail', args=[document.pk]),
                'file_url': reverse('document_serve', args=[document.pk]),
            }
            for document in metrics['recent_documents']
        ],
        'recent_logs': [
            {
                'username': log.user.username if log.user else 'ລະບົບ',
                'user_initial': log.user.username[:1].upper() if log.user else 'ລ',
                'action': log.action,
                'action_display': log.get_action_display(),
                'description': log.description,
                'created_at': timezone.localtime(log.created_at).strftime('%d/%m/%Y %H:%M'),
            }
            for log in metrics['recent_logs']
        ],
    }
    response = JsonResponse(payload)
    response['Cache-Control'] = 'no-store'
    return response


@login_required(login_url='/login/')
def audit_log_list(request):
    """ໜ້າ Audit Logs ພ້ອມ Filter ຕາມ Action, User ແລະ Search Query"""
    if not policies.can_view_audit_logs(request.user):
        raise PermissionDenied
    action_filter = request.GET.get('action', '')
    user_filter = request.GET.get('user', '')
    search = request.GET.get('q', '').strip()

    logs = selectors.get_audit_logs(
        action_filter=action_filter,
        user_filter=user_filter,
        search=search
    )

    users = User.objects.all().order_by('username')
    paginator = Paginator(logs, 20)
    page_obj = paginator.get_page(request.GET.get('page', 1))

    return render(request, 'documents/audit_log.html', {
        'logs': page_obj,
        'users': users,
        'action_choices': AuditLog.ACTION_CHOICES,
        'selected_action': action_filter,
        'selected_user': user_filter,
        'search_query': search,
    })


@login_required(login_url='/login/')
def audit_log_export_csv(request):
    """Export Audit Log ເປັນ CSV ພ້ອມ UTF-8 BOM ສຳລັບ Microsoft Excel"""
    if not policies.can_view_audit_logs(request.user):
        raise PermissionDenied
    response = HttpResponse(content_type='text/csv; charset=utf-8-sig')
    timestamp = timezone.now().strftime('%Y%m%d_%H%M%S')
    response['Content-Disposition'] = f'attachment; filename="audit_log_{timestamp}.csv"'

    writer = csv.writer(response)
    writer.writerow(['ວັນທີ-ເວລາ', 'ຜູ້ໃຊ້', 'ການກະທຳ', 'ເອກະສານ', 'ລາຍລະອຽດ', 'IP Address'])

    logs = selectors.get_audit_logs()
    for log in logs:
        writer.writerow([
            log.created_at.strftime('%Y-%m-%d %H:%M:%S'),
            log.user.username if log.user else 'ລະບົບ',
            log.get_action_display(),
            log.document.title if log.document else '-',
            log.description,
            log.ip_address or '-'
        ])

    return response


@login_required(login_url='/login/')
def quick_search_api(request):
    """API ສຳລັບ Command Palette (Ctrl+K) Global Search"""
    query = request.GET.get('q', '').strip()
    data = selectors.get_quick_search_results(query, user=request.user)

    doc_results = []
    for d in data['documents']:
        doc_results.append({
            'id': d.id,
            'title': d.title,
            'category': d.category.name if d.category else 'ບໍ່ມີໝວດໝູ່',
            'file_icon': d.file_icon(),
            'size': d.human_file_size(),
            'url': f'/detail/{d.id}/',
        })

    cat_results = [
        {
            'id': c.id,
            'name': c.name,
            'icon': c.icon,
            'color': c.color,
            'url': f'/?category={c.id}'
        }
        for c in data['categories']
    ]

    return JsonResponse({
        'documents': doc_results,
        'categories': cat_results,
    })
