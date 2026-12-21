import mimetypes
from django.core.exceptions import PermissionDenied
from django.shortcuts import render, redirect
from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_POST
from django.views.decorators.clickjacking import xframe_options_sameorigin
from django.contrib import messages
from django.http import HttpResponse, Http404

from .. import policies, selectors
from ..services import share_service
from ..validators import sanitize_download_filename


@login_required(login_url='/login/')
@require_POST
def document_share_create(request, pk):
    """ສ້າງ Link ແບ່ງປັນເອກະສານ"""
    document = selectors.get_document_by_id(pk, user=request.user)
    if not document:
        raise Http404("Document not found")
    if not policies.can_share_document(request.user, document):
        raise PermissionDenied

    allow_download = request.POST.get('allow_download') == 'on'
    expires_in_days = request.POST.get('expires_in_days')

    share_service.create_share_link(
        document=document,
        user=request.user,
        allow_download=allow_download,
        expires_in_days=expires_in_days,
        request=request
    )
    messages.success(request, 'ສ້າງລິ້ງແບ່ງປັນເອກະສານສຳເລັດແລ້ວ')
    return redirect('document_detail', pk=pk)


def document_shared_view(request, token):
    """ໜ້າສາທາລະນະສຳລັບຜູ້ທີ່ໄດ້ຮັບລິ້ງ Share (ບໍ່ຕ້ອງ login)"""
    share = selectors.get_share_by_token(token)
    if not share or not share.is_valid() or share.document.is_deleted:
        return render(request, 'documents/share_expired.html')

    return render(request, 'documents/share_public.html', {
        'share': share,
        'document': share.document
    })


@xframe_options_sameorigin
def shared_file_serve(request, token):
    """ດາວໂຫຼດ/ເບິ່ງໄຟລ໌ຜ່ານ Share Token"""
    share = selectors.get_share_by_token(token)
    if not share or not share.is_valid() or share.document.is_deleted:
        raise Http404("ລິ້ງນີ້ໝົດອາຍຸ ຫຼື ບໍ່ສາມາດໃຊ້ງານໄດ້ແລ້ວ")

    is_download = request.GET.get('download', '0') == '1'
    if is_download and not share.allow_download:
        return HttpResponse("ການດາວໂຫຼດບໍ່ໄດ້ຮັບອະນຸຍາດ", status=403)

    document = share.document
    file_content = share_service.read_shared_file_content(share, is_download=is_download)
    content_type, _ = mimetypes.guess_type(document.filename())
    response = HttpResponse(file_content, content_type=content_type or 'application/octet-stream')
    safe_filename = sanitize_download_filename(document.filename())

    if is_download:
        response['Content-Disposition'] = f'attachment; filename="{safe_filename}"'
    else:
        response['Content-Disposition'] = f'inline; filename="{safe_filename}"'

    return response
