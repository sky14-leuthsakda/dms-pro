import mimetypes
from django.shortcuts import render
from django.contrib.auth.decorators import login_required
from django.views.decorators.clickjacking import xframe_options_sameorigin
from django.http import HttpResponse, Http404

from .. import policies, selectors
from ..services import version_service
from ..validators import sanitize_download_filename


@login_required(login_url='/login/')
def document_versions(request, pk):
    """ສະແດງປະຫວັດ Version ທັງໝົດຂອງເອກະສານ"""
    document = selectors.get_document_by_id(pk, user=request.user)
    if not document:
        raise Http404("Document not found")

    versions = document.versions.all()
    return render(request, 'documents/document_versions.html', {
        'document': document,
        'versions': versions,
    })


@login_required(login_url='/login/')
@xframe_options_sameorigin
def version_serve(request, pk):
    """Preview / Download ເອກະສານ Version ເກົ່າ"""
    version = selectors.get_document_version_by_id(pk)
    if not version or not policies.can_view_document(request.user, version.document):
        raise Http404("Version not found")

    file_content = version_service.read_version_file_content(version)
    content_type, _ = mimetypes.guess_type(version.filename())
    response = HttpResponse(file_content, content_type=content_type or 'application/octet-stream')
    safe_filename = sanitize_download_filename(version.filename())
    response['Content-Disposition'] = f'inline; filename="{safe_filename}"'
    return response
