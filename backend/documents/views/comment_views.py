from django.shortcuts import redirect
from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_POST
from django.contrib import messages
from django.http import Http404

from .. import selectors
from ..services import comment_service


@login_required(login_url='/login/')
@require_POST
def document_comment_create(request, pk):
    """ເພີ່ມຄຳເຫັນໃສ່ເອກະສານ"""
    document = selectors.get_document_by_id(pk, user=request.user)
    if not document:
        raise Http404("Document not found")

    comment_text = request.POST.get('comment', '').strip()
    if comment_text:
        comment_service.add_document_comment(
            document=document,
            user=request.user,
            text=comment_text,
            request=request
        )
        messages.success(request, 'ເພີ່ມຄຳເຫັນສຳເລັດແລ້ວ')
    return redirect('document_detail', pk=pk)


@login_required(login_url='/login/')
@require_POST
def document_comment_delete(request, comment_id):
    """ລົບຄຳເຫັນ"""
    comment = selectors.get_document_comment_by_id(comment_id)
    if not comment:
        raise Http404("Comment not found")

    doc_id = comment.document.id
    if comment_service.delete_document_comment(comment, request.user):
        messages.success(request, 'ລົບຄຳເຫັນສຳເລັດແລ້ວ')
    else:
        messages.error(request, 'ທ່ານບໍ່ມີສິດລົບຄຳເຫັນນີ້')
    return redirect('document_detail', pk=doc_id)
