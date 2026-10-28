import csv
from django.shortcuts import render
from django.contrib.auth.decorators import login_required
from django.contrib.auth.models import User
from django.core.paginator import Paginator
from django.http import HttpResponse, JsonResponse
from django.utils import timezone

from ..models import AuditLog
from .. import selectors


@login_required(login_url='/login/')
def dashboard(request):
    """ໜ້າ Dashboard ສະແດງ Metrics, Storage Quota ແລະ Charts"""
    metrics = selectors.get_dashboard_metrics()
    return render(request, 'documents/dashboard.html', metrics)


@login_required(login_url='/login/')
def audit_log_list(request):
    """ໜ້າ Audit Logs ພ້ອມ Filter ຕາມ Action, User ແລະ Search Query"""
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
    data = selectors.get_quick_search_results(query)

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
