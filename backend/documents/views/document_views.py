import mimetypes
from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_POST
from django.views.decorators.clickjacking import xframe_options_sameorigin
from django.contrib import messages
from django.core.paginator import Paginator
from django.http import HttpResponse, JsonResponse, Http404
from django.utils import timezone

from ..models import Document, Category, Tag
from ..forms import DocumentForm, DocumentCommentForm, DocumentShareForm
from .. import policies, selectors
from ..services import document_service
from ..validators import sanitize_download_filename


@login_required(login_url='/login/')
def document_list(request):
    """ໜ້າລາຍການເອກະສານທັງໝົດ ພ້ອມ Filter, Search, Tabs ແລະ Sorting"""
    query = request.GET.get('q', '').strip()
    category_id = request.GET.get('category', '')
    status_filter = request.GET.get('status', '')
    confidentiality_filter = request.GET.get('confidentiality', '')
    tag_id = request.GET.get('tag', '')
    file_type = request.GET.get('file_type', '')
    sort = request.GET.get('sort', 'newest')
    tab = request.GET.get('tab', 'all')
    view_mode = request.GET.get('view', 'grid')

    documents = selectors.filter_documents(
        user=request.user,
        query=query,
        category_id=category_id,
        status_filter=status_filter,
        confidentiality_filter=confidentiality_filter,
        tag_id=tag_id,
        file_type=file_type,
        sort=sort,
        tab=tab
    )

    counts = selectors.get_document_tab_counts(request.user)
    user_favorites = selectors.get_user_favorite_ids(request.user)

    paginator = Paginator(documents, 12)
    page_obj = paginator.get_page(request.GET.get('page', 1))

    categories = selectors.get_categories_with_counts()
    tags = Tag.objects.all()

    return render(request, 'documents/document_list.html', {
        'documents': page_obj,
        'query': query,
        'categories': categories,
        'tags': tags,
        'selected_category': category_id,
        'selected_status': status_filter,
        'selected_confidentiality': confidentiality_filter,
        'selected_tag': tag_id,
        'selected_file_type': file_type,
        'selected_sort': sort,
        'current_tab': tab,
        'view_mode': view_mode,
        'can_upload': document_service.can_user_upload(request.user),
        'user_favorites': user_favorites,
        'all_count': counts['all_count'],
        'favorites_count': counts['favorites_count'],
        'my_docs_count': counts['my_docs_count'],
        'trash_count': counts['trash_count'],
    })


@login_required(login_url='/login/')
def document_detail(request, pk):
    """ໜ້າເບິ່ງລາຍລະອຽດເອກະສານ, ປະຫວັດ, ຄຳເຫັນ, ການແບ່ງປັນ"""
    document = selectors.get_document_detail(pk, user=request.user)
    if not document:
        raise Http404("Document not found")

    comments = document.comments.all()
    versions = document.versions.all()
    shares = document.shares.all()
    signatures = document.signatures.all()
    user_favs = selectors.get_user_favorite_ids(request.user)
    is_favorite = document.id in user_favs
    can_edit = document_service.can_user_edit_document(request.user, document)

    return render(request, 'documents/document_detail.html', {
        'document': document,
        'comments': comments,
        'versions': versions,
        'shares': shares,
        'signatures': signatures,
        'is_favorite': is_favorite,
        'can_edit': can_edit,
        'comment_form': DocumentCommentForm(),
        'share_form': DocumentShareForm(),
    })


@login_required(login_url='/login/')
def document_upload(request):
    """ອັບໂຫຼດເອກະສານໃໝ່"""
    if not document_service.can_user_upload(request.user):
        messages.error(request, 'ທ່ານບໍ່ມີສິດອັບໂຫຼດເອກະສານ (ຕ້ອງເປັນ Editor ຫຼື Admin)')
        return redirect('document_list')

    if request.method == 'POST':
        form = DocumentForm(request.POST, request.FILES)
        if form.is_valid():
            uploaded_file = request.FILES.get('file')
            doc = document_service.create_document(
                form=form,
                user=request.user,
                uploaded_file=uploaded_file,
                request=request
            )
            messages.success(request, f'ອັບໂຫຼດເອກະສານ "{doc.title}" ສຳເລັດແລ້ວ')
            return redirect('document_list')
    else:
        form = DocumentForm()

    categories = Category.objects.all()
    tags = Tag.objects.all()
    return render(request, 'documents/document_upload.html', {
        'form': form,
        'categories': categories,
        'tags': tags,
    })


@login_required(login_url='/login/')
def document_edit(request, pk):
    """ແກ້ໄຂເອກະສານ"""
    document = selectors.get_document_by_id(pk, user=request.user)
    if not document:
        raise Http404("Document not found")

    if not document_service.can_user_edit_document(request.user, document):
        messages.error(request, 'ທ່ານບໍ່ມີສິດແກ້ໄຂເອກະສານນີ້')
        return redirect('document_list')

    if request.method == 'POST':
        form = DocumentForm(request.POST, request.FILES, instance=document)
        if form.is_valid():
            new_file = request.FILES.get('file')
            version_note = request.POST.get('version_note', '')
            doc = document_service.update_document(
                document=document,
                form=form,
                new_file=new_file,
                version_note=version_note,
                user=request.user,
                request=request
            )
            messages.success(request, f'ບັນທຶກການແກ້ໄຂເອກະສານ "{doc.title}" ສຳເລັດແລ້ວ')
            return redirect('document_list')
    else:
        form = DocumentForm(instance=document)

    categories = Category.objects.all()
    tags = Tag.objects.all()
    return render(request, 'documents/document_edit.html', {
        'form': form,
        'document': document,
        'categories': categories,
        'tags': tags,
    })


@login_required(login_url='/login/')
def document_delete(request, pk):
    """Soft delete (ຍ້າຍໄປຖັງຂີ້ເຫຍື້ອ)"""
    document = selectors.get_document_by_id(pk, user=request.user)
    if not document:
        raise Http404("Document not found")

    if not document_service.can_user_edit_document(request.user, document):
        messages.error(request, 'ທ່ານບໍ່ມີສິດລົບເອກະສານນີ້')
        return redirect('document_list')

    if request.method == 'POST':
        document_service.soft_delete_document(document, request.user, request)
        messages.success(request, f'ຍ້າຍເອກະສານ "{document.title}" ໄປຖັງຂີ້ເຫຍື້ອແລ້ວ')
        return redirect('document_list')

    return render(request, 'documents/document_confirm_delete.html', {
        'document': document,
        'action_type': 'trash'
    })


@login_required(login_url='/login/')
def trash_list(request):
    """ລາຍການເອກະສານໃນຖັງຂີ້ເຫຍື້ອ"""
    documents = selectors.get_trash_documents(request.user)
    paginator = Paginator(documents, 12)
    page_obj = paginator.get_page(request.GET.get('page', 1))

    return render(request, 'documents/trash.html', {
        'documents': page_obj,
        'trash_count': documents.count()
    })


@login_required(login_url='/login/')
def document_restore(request, pk):
    """ກູ້ຄືນເອກະສານຈາກຖັງຂີ້ເຫຍື້ອ"""
    document = selectors.get_document_by_id(pk, include_deleted=True, user=request.user)
    if not document or not document.is_deleted:
        raise Http404("Document not found in trash")

    if not document_service.can_user_edit_document(request.user, document):
        messages.error(request, 'ທ່ານບໍ່ມີສິດກູ້ຄືນເອກະສານນີ້')
        return redirect('trash_list')

    document_service.restore_document(document, request.user, request)
    messages.success(request, f'ກູ້ຄືນເອກະສານ "{document.title}" ສຳເລັດແລ້ວ')
    return redirect('trash_list')


@login_required(login_url='/login/')
def document_permanent_delete(request, pk):
    """ລົບເອກະສານຖາວອນອອກຈາກລະບົບ"""
    document = selectors.get_document_by_id(pk, include_deleted=True, user=request.user)
    if not document or not document.is_deleted:
        raise Http404("Document not found in trash")

    if not policies.can_permanent_delete_document(request.user, document):
        messages.error(request, 'ທ່ານບໍ່ມີສິດລົບຖາວອນເອກະສານນີ້')
        return redirect('trash_list')

    if request.method == 'POST':
        title = document_service.permanent_delete_document(document, request.user, request)
        messages.success(request, f'ລົບເອກະສານ "{title}" ຖາວອນສຳເລັດແລ້ວ')
        return redirect('trash_list')

    return render(request, 'documents/document_confirm_delete.html', {
        'document': document,
        'action_type': 'permanent'
    })


@login_required(login_url='/login/')
@require_POST
def empty_trash(request):
    """ລ້າງຖັງຂີ້ເຫຍື້ອທັງໝົດ"""
    count = document_service.empty_trash_for_user(request.user, request)
    messages.success(request, f'ລ້າງຖັງຂີ້ເຫຍື້ອ {count} ລາຍການຮຽບຮ້ອຍແລ້ວ')
    return redirect('trash_list')


@login_required(login_url='/login/')
@require_POST
def toggle_favorite(request, pk):
    """AJAX endpoint ສຳລັບຕິດດາວ/ຍົກເລີກຕິດດາວ (Bookmark)"""
    document = selectors.get_document_by_id(pk, user=request.user)
    if not document:
        return JsonResponse({'status': 'error', 'message': 'Document not found'}, status=404)

    favorited, total_favs = document_service.toggle_document_favorite(document, request.user)
    return JsonResponse({
        'status': 'ok',
        'favorited': favorited,
        'total_favorites': total_favs,
        'message': 'ຕິດດາວສຳເລັດ' if favorited else 'ຍົກເລີກຕິດດາວສຳເລັດ'
    })


@login_required(login_url='/login/')
@require_POST
def bulk_document_actions(request):
    """ຈັດການຫຼາຍເອກະສານພ້ອມກັນ (Bulk ZIP download, Bulk trash, Bulk restore, Bulk change category)"""
    action = request.POST.get('bulk_action')
    doc_ids = request.POST.getlist('selected_docs[]')

    if not doc_ids:
        messages.warning(request, 'ກະລຸນາເລືອກເອກະສານຢ່າງໜ້ອຍ 1 ລາຍການ')
        return redirect('document_list')

    documents = Document.objects.filter(id__in=doc_ids)

    if action == 'download_zip':
        zip_bytes = document_service.bulk_download_zip_archive(documents, request.user, request)
        response = HttpResponse(zip_bytes, content_type='application/zip')
        timestamp = timezone.now().strftime('%Y%m%d_%H%M%S')
        safe_zip_name = sanitize_download_filename(f'DMS_Export_{timestamp}.zip', default='DMS_Export.zip')
        response['Content-Disposition'] = f'attachment; filename="{safe_zip_name}"'
        return response

    elif action == 'trash':
        count = document_service.bulk_trash_documents(documents, request.user, request)
        messages.success(request, f'ຍ້າຍ {count} ເອກະສານໄປຖັງຂີ້ເຫຍື້ອແລ້ວ')
        return redirect('document_list')

    elif action == 'restore':
        count = document_service.bulk_restore_documents(documents, request.user, request)
        messages.success(request, f'ກູ້ຄືນ {count} ເອກະສານສຳເລັດແລ້ວ')
        return redirect('trash_list')

    elif action == 'category':
        cat_id = request.POST.get('target_category')
        if cat_id:
            updated, cat = document_service.bulk_assign_category(documents, cat_id, user=request.user)
            if cat:
                messages.success(request, f'ປ່ຽນໝວດໝູ່ເປັນ "{cat.name}" ຈຳນວນ {updated} ເອກະສານສຳເລັດ')
        return redirect('document_list')

    return redirect('document_list')


@login_required(login_url='/login/')
@xframe_options_sameorigin
def document_serve(request, pk):
    """ຖອດລະຫັດ ແລະ ສົ່ງໄຟລ໌ (ຮອງຮັບ Preview ແລະ Download)"""
    document = selectors.get_document_by_id(pk, include_deleted=True, user=request.user)
    if not document:
        raise Http404("Document not found")

    is_download = request.GET.get('download', '0') == '1'
    try:
        file_content = document_service.serve_document_content(
            document=document,
            is_download=is_download,
            user=request.user,
            request=request
        )
    except Exception as e:
        raise Http404(f"File cannot be read: {e}")

    content_type, _ = mimetypes.guess_type(document.filename())
    response = HttpResponse(file_content, content_type=content_type or 'application/octet-stream')
    safe_filename = sanitize_download_filename(document.filename())

    if is_download:
        response['Content-Disposition'] = f'attachment; filename="{safe_filename}"'
    else:
        response['Content-Disposition'] = f'inline; filename="{safe_filename}"'

    return response
