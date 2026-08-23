from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.contrib.auth.models import User
from django.core.paginator import Paginator
from django.contrib import messages
from django.http import HttpResponse
from django.views.decorators.clickjacking import xframe_options_sameorigin
from django.db.models import Q
from django.core.mail import send_mail
from django.conf import settings
import mimetypes
from pypdf import PdfReader
import io
from .models import Document, AuditLog, Category, DocumentVersion
from .forms import DocumentForm

def notify_admins_new_document(document): 
    """ສົ່ງ email ແຈ້ງ admin ທຸກຄົນ ເມື່ອມີເອກະສານໃໝ່ upload"""
    admin_emails = list(
        User.objects.filter(is_staff=True).exclude(email='').values_list('email', flat=True)
    )
    if not admin_emails:
        return

    try:
        send_mail(
            subject=f'[DMS Pro] ມີເອກະສານໃຫມ່: {document.title}',
            message=(
                f'ຜູ້ໃຊ້ {document.uploaded_by.username} ໄດ້ອັບໂຫລດເອກະສານໃຫມ່\n\n'
                f'ຊື່ເອກະສານ {document.title} \n'
                f'ຫມວດຫມູ່ {document.category or "ບໍ່ມີ"}\n'
                f'ວັນທີ {document.created_at.strftime("%d/%m/%Y %H:%M")}\n\n'
                f'ເຂົ້າລະບົບເພື່ອກວດເບິ່ງ: http://127.0.0.1:8000/'
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=admin_emails,
            fail_silently=True,
        )
    except Exception:
        # ຖ້າສົ່ງ email ບໍ່ສຳເລັດ (SMTP error) ບໍ່ໃຫ້ upload ລົ້ມເຫລວນຳ
        pass


def extract_text_from_pdf(document):
    """ດຶງຂໍ້ຄວາມທັງໝົດອອກຈາກ PDF (ຖ້າເປັນ PDF), ຄືນຄ່າຫວ່າງຖ້າບໍ່ແມ່ນ PDF ຫຼື ດຶງບໍ່ໄດ້"""
    if document.file_extension() != '.pdf':
        return ''
    try:
        # ອ່ານຜ່ານ Django storage — ຈະຖືກຖອດລະຫັດອັດຕະໂນມັດ
        file_bytes = document.file.read()
        reader = PdfReader(io.BytesIO(file_bytes))
        text = ''
        for page in reader.pages:
            text += page.extract_text() or ''
        return text
    except Exception:
        # ຖ້າ PDF ເສຍ/ອ່ານບໍ່ໄດ້ ບໍ່ໃຫ້ລະບົບ crash, ພຽງແຕ່ບໍ່ມີຂໍ້ຄວາມຄົ້ນຫາ
        return ''

def can_edit_document(user, document):
    """ກວດວ່າ user ນີ້ມີສິດແກ້ໄຂ/ລົບ document ນີ້ບໍ່"""

    if user.is_staff:
        return True
    
    if user.groups.filter(name="Editor").exists() and document.uploaded_by == user:
        return True
    
    return False

def can_upload(user):
    """ກວດວ່າ user ນີ້ມີສິດອັບໂຫລດເອກະສານໃຫມ່ບໍ່ (Viewer ບໍ່ໄດ້)"""

    return user.is_staff or user.groups.filter(name="Editor").exists()

# function ຊ່ວຍບັນທຶກ AuditLog ທຸກຄັ້ງທີ່ມີການກະທຳ
def log_action(user, action, document=None, request=None, description=''):
    # ດຶງ IP address ຂອງຜູ້ໃຊ້
    ip = None
    if request:
        ip = request.META.get('HTTP_X_FORWARDED_FOR', request.META.get('REMOTE_ADDR'))
        if ip:
            ip = ip.split(',')[0].strip()    
    # ສ້າງ record ໃໝ່ໃນຕາຕະລາງ AuditLog
    AuditLog.objects.create(
        user=user,
        action=action,
        document=document,
        description=description,
        ip_address=ip
    )

@login_required(login_url='/login/')
def document_list(request):
    # ດຶງຄຳຄົ້ນຫາຈາກ URL ຖ້າບໍ່ມີໃຫ້ເປັນຄ່າຫວ່າງ
    query = request.GET.get('q', '')
    # ດຶງ category ທີ່ເລືອກຈາກ URL ຖ້າບໍ່ມີໃຫ້ເປັນຄ່າຫວ່າງ
    category_id = request.GET.get('category', '')
    # ດຶງ category ທັງໝົດສຳລັບສະແດງໃນ dropdown
    categories = Category.objects.all()
    # ດຶງເອກະສານທັງໝົດກ່ອນ
    documents = Document.objects.all()
     # ຖ້າມີຄຳຄົ້ນຫາ ໃຫ້ filter ຕາມຊື່ ຫຼື ເນື້ອຫາຂ້າງໃນ PDF
    if query:
        documents = documents.filter(
            Q(title__icontains=query) | Q(extracted_text__icontains=query)
        )
    # ຖ້າເລືອກ category ໃຫ້ filter ຕາມ category
    if category_id:
        documents = documents.filter(category__id=category_id)

    # ---- Pagination: ແບ່ງຫນ້າ ຫນ້າລະ 10 ລາຍການ ----
    paginator = Paginator(documents, 10)
    page_number = request.GET.get('page', 1)
    page_obj = paginator.get_page(page_number)

    return render(request, 'documents/document_list.html', {
        'documents': page_obj,
        'query': query,
        'categories': categories,
        'selected_category': category_id,
        'can_upload': can_upload(request.user),
    })

@login_required(login_url='/login/')
def document_upload(request):
    if not can_upload(request.user):
        messages.error(request, 'ທ່ານບໍ່ມີສິດອັບໂຫລດເອກະສານ (ຕ້ອງເປັນ Editor ຫລື Admin)')
        return redirect('document_list')
    
    if request.method == 'POST':
        form = DocumentForm(request.POST, request.FILES)
        if form.is_valid():
            document = form.save(commit=False)
            document.uploaded_by = request.user
            document.save()

            # ດຶງຂໍ້ຄວາມຈາກ PDF ສຳລັບ full-text search (ຫຼັງ save ຄັ້ງທຳອິດ ເພື່ອໃຫ້ໄຟລ໌ຖືກເຂົ້າລະຫັດ+ບັນທຶກກ່ອນ)
            document.extracted_text = extract_text_from_pdf(document)
            document.save(update_fields=['extracted_text'])

            # ບັນທຶກວ່າໃຜ upload ເອກະສານໃດ
            log_action(request.user, 'upload', document, request,
                      f'ອັບໂຫຼດເອກະສານ: {document.title}')

            # ແຈ້ງ email ໃຫ້ admin ຮູ້ວ່າມີເອກະສານໃໝ່
            notify_admins_new_document(document)
            
            return redirect('document_list')
    else:
        form = DocumentForm()
    return render(request, 'documents/document_upload.html', {'form': form})

@login_required(login_url='/login/')
def document_edit(request, pk):
    document = Document.objects.get(id=pk)

    if not can_edit_document(request.user, document):
        messages.error(request, 'ທ່ານບໍ່ມີສິດແກ້ໄຂເອກະສານນີ້')
        return redirect('document_list')
    
    if request.method == 'POST':
        # ຈື່ໄຟລ໌ເກົ່າໄວ້ກ່ອນ ຖ້າມີການ upload ໄຟລ໌ໃໝ່ທັບ
        old_file = document.file
        is_new_file = 'file' in request.FILES

        form = DocumentForm(request.POST, request.FILES, instance=document)
        if form.is_valid():
            form.save()

            if is_new_file:
                # ສ້າງ version ໃໝ່ ເກັບໄຟລ໌ເກົ່າໄວ້
                last_version = document.versions.first()
                next_version_number = (last_version.version_number + 1) if last_version else 1
                DocumentVersion.objects.create(
                    document=document,
                    file=old_file,
                    version_number=next_version_number,
                    edited_by=request.user,
                )
                # ດຶງຂໍ້ຄວາມໃໝ່ຈາກ PDF ຄືນ (ຖ້າມີການປ່ຽນໄຟລ໌)
                document.extracted_text = extract_text_from_pdf(document)
                document.save(update_fields=['extracted_text'])

            # ບັນທຶກວ່າໃຜ ແກ້ໄຂ ເອກະສານໃດ
            log_action(request.user, 'edit', document, request,
                      f'ແກ້ໄຂເອກະສານ: {document.title}')
            return redirect('document_list')
    else:
        form = DocumentForm(instance=document)
    return render(request, 'documents/document_edit.html', {
        'form': form,
        'document': document
    })

@login_required(login_url='/login/')
def document_delete(request, pk):
    document = Document.objects.get(id=pk)
    if not can_edit_document(request.user, document):
        messages.error(request, 'ທ່ານບໍ່ມີສິດລົບເອກະສານນີ້')
        return redirect('document_list')
    
    if request.method == 'POST':
        # ບັນທຶກກ່ອນລົບ ເພາະຖ້າລົບແລ້ວຈະບໍ່ມີຂໍ້ມູນ
        log_action(request.user, 'delete', None, request,
                  f'ລົບເອກະສານ: {document.title}')
        document.delete()
        return redirect('document_list')
    
    return render(request, 'documents/document_confirm_delete.html', {'document': document})

@login_required(login_url='/login/')
def dashboard(request):
    # ນັບຈຳນວນທັງໝົດ
    total_documents = Document.objects.count()
    total_users = User.objects.count()
    total_categories = Category.objects.count()
    # ເອກະສານ 5 ອັນລ່າສຸດ
    recent_documents = Document.objects.order_by('-created_at')[:5]
    # ກິດຈະກຳ 5 ອັນລ່າສຸດ
    recent_logs = AuditLog.objects.order_by('-created_at')[:5]
    # ນັບເອກະສານແຕ່ລະ category
    categories = Category.objects.all()
    category_stats = []
    for cat in categories:
        count = Document.objects.filter(category=cat).count()
        category_stats.append({'name': cat.name, 'count': count})

    # ---- ຂໍ້ມູນສຳລັບ Pie Chart (ຊື່ + ຈຳນວນ ແຍກເປັນ 2 list) ----
    chart_labels = [stat['name'] for stat in category_stats]
    chart_data = [stat['count'] for stat in category_stats]

    # ---- ຂໍ້ມູນສຳລັບ Bar Chart (ນັບກິດຈະກຳແຕ່ລະປະເພດ) ----
    action_labels = []
    action_data = []
    for action_code, action_name in AuditLog.ACTION_CHOICES:
        count = AuditLog.objects.filter(action=action_code).count()
        if count > 0:
            action_labels.append(action_name)
            action_data.append(count)

    return render(request, 'documents/dashboard.html', {
        'total_documents': total_documents,
        'total_users': total_users,
        'total_categories': total_categories,
        'recent_documents': recent_documents,
        'recent_logs': recent_logs,
        'category_stats': category_stats,
        'chart_labels': chart_labels,
        'chart_data': chart_data,
        'action_labels': action_labels,
        'action_data': action_data,
    })

@login_required(login_url='/login/')
def audit_log_list(request):
    # ດຶງ log ທັງໝົດ ຮຽງຈາກໃໝ່ໄປເກົ່າ
    logs = AuditLog.objects.all().order_by('-created_at')
    return render(request, 'documents/audit_log.html', {'logs': logs})

@login_required(login_url='/login/')
@xframe_options_sameorigin
def document_serve(request, pk):
    """
    ປະຕູຜ່ານ: ຖອດລະຫັດໄຟລ໌ ແລ້ວສົ່ງກັບຄືນ (ໃຊ້ແທນ document.file.url ໂດຍກົງ)
    ໃຊ້ໄດ້ທັງ preview (ໃນ iframe/img) ແລະ download
    """
    document = get_object_or_404(Document, pk=pk)

    # ອ່ານໄຟລ໌ຜ່ານ Django storage — ຈະຖືກຖອດລະຫັດອັດຕະໂນມັດ (ຈາກ _open ໃນ storage.py)
    file_content = document.file.read()

    content_type, _ = mimetypes.guess_type(document.filename())
    response = HttpResponse(file_content, content_type=content_type or 'application/octet-stream')
    response['Content-Disposition'] = f'inline; filename="{document.filename()}"'
    return response

@login_required(login_url='/login/')
def document_versions(request, pk):
    """ສະແດງລາຍການປະຫວັດສະບັບຂອງເອກະສານໜຶ່ງ"""
    document = get_object_or_404(Document, pk=pk)
    versions = document.versions.all()
    return render(request, 'documents/document_versions.html', {
        'document': document,
        'versions': versions,
    })

@login_required(login_url='/login/')
@xframe_options_sameorigin
def version_serve(request, pk):
    """ປະຕູຜ່ານສຳລັບເບິ່ງ/ດາວໂຫລດໄຟລ໌ສະບັບເກົ່າ (ຄືກັນກັບ document_serve ແຕ່ສຳລັບ DocumentVersion)"""
    version = get_object_or_404(DocumentVersion, pk=pk)
    file_content = version.file.read()

    content_type, _ = mimetypes.guess_type(version.filename())
    response = HttpResponse(file_content, content_type=content_type or 'application/octet-stream')
    response['Content-Disposition'] = f'inline; filename="{version.filename()}"'
    return response