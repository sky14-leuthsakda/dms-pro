from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_POST
from django.contrib import messages
from django.http import JsonResponse, Http404, HttpResponse
from django.urls import reverse

from documents import selectors as doc_selectors
from documents.validators import sanitize_download_filename
from services.pdf_service import generate_qr_code_base64, stamp_signature_on_pdf

from ..forms import SignDocumentForm, SignatureRequestForm
from .. import selectors
from ..services import signature_service


@login_required(login_url='/login/')
def signature_dashboard(request):
    """Dashboard ລວມສຳລັບ Digital Signatures"""
    pending_requests = selectors.get_pending_signature_requests(request.user)
    my_signatures = selectors.get_user_completed_signatures(request.user)
    sent_requests = selectors.get_user_sent_signature_requests(request.user)
    saved_sig = selectors.get_user_saved_signature(request.user)

    return render(request, 'signatures/signature_list.html', {
        'pending_requests': pending_requests,
        'my_signatures': my_signatures,
        'sent_requests': sent_requests,
        'saved_sig': saved_sig,
    })


@login_required(login_url='/login/')
def sign_document(request, doc_id):
    """ໜ້າຈໍເຊັນ Digital Signature ສຳລັບເອກະສານ"""
    document = doc_selectors.get_document_by_id(doc_id, user=request.user)
    if not document:
        raise Http404("Document not found")

    saved_sig = selectors.get_user_saved_signature(request.user)

    if request.method == 'POST':
        form = SignDocumentForm(request.POST)
        signature_data = request.POST.get('signature_data', '').strip()
        signer_title = request.POST.get('signer_title', '').strip()
        signature_type = request.POST.get('signature_type', 'draw')
        notes = request.POST.get('notes', '').strip()

        if not signature_data:
            messages.error(request, 'ກະລຸນາແຕ້ມ ຫຼື ເລືອກລາຍເຊັນກ່ອນຢືນຢັນ')
            return render(request, 'signatures/sign_document.html', {
                'document': document,
                'form': form,
                'saved_sig': saved_sig,
            })

        sig = signature_service.execute_document_signature(
            document=document,
            user=request.user,
            signature_data=signature_data,
            signer_title=signer_title,
            signature_type=signature_type,
            notes=notes,
            request=request
        )

        messages.success(request, f'ເຊັນເອກະສານ "{document.title}" ສຳເລັດແລ້ວ! ເລກໃບຢັ້ງຢືນ: {sig.certificate_id}')
        return redirect('verify_certificate', certificate_id=sig.certificate_id)

    else:
        initial_title = saved_sig.title if saved_sig else ''
        form = SignDocumentForm(initial={'signer_title': initial_title})

    return render(request, 'signatures/sign_document.html', {
        'document': document,
        'form': form,
        'saved_sig': saved_sig,
    })


@login_required(login_url='/login/')
@require_POST
def save_profile_signature(request):
    """AJAX Endpoint: ບັນທຶກລາຍເຊັນປະຈຳຕົວຂອງຜູ້ໃຊ້ໄວ້ໃຊ້ຄັ້ງຕໍ່ໄປ"""
    signature_data = request.POST.get('signature_data', '').strip()
    title = request.POST.get('title', '').strip()

    if not signature_data:
        return JsonResponse({'status': 'error', 'message': 'ບໍ່ພົບຂໍ້ມູນລາຍເຊັນ'}, status=400)

    saved_sig = signature_service.save_user_signature(
        user=request.user,
        signature_data=signature_data,
        title=title
    )

    return JsonResponse({
        'status': 'ok',
        'message': 'ບັນທຶກລາຍເຊັນປະຈຳຕົວສຳເລັດແລ້ວ!',
        'title': saved_sig.title
    })


def verify_certificate(request, certificate_id):
    """
    ໜ້າກວດສອບໃບຢັ້ງຢືນ Digital Signature (Certificate of Authenticity)
    ພ້ອມລະບົບກວດສອບ Anti-Tampering Check
    """
    signature = selectors.get_signature_by_certificate_id(certificate_id)
    if not signature:
        raise Http404("Certificate not found")

    is_intact = signature.is_document_intact()

    full_verify_url = request.build_absolute_uri(reverse('verify_certificate', args=[certificate_id]))
    qr_code_base64 = generate_qr_code_base64(full_verify_url)

    return render(request, 'signatures/verify_certificate.html', {
        'signature': signature,
        'document': signature.document,
        'is_intact': is_intact,
        'qr_code': qr_code_base64,
        'verify_url': full_verify_url,
    })


def download_stamped_pdf(request, certificate_id):
    """
    ດາວໂຫຼດໄຟລ໌ PDF ຕົ້ນສະບັບ ພ້ອມປະທັບກາ Digital Signature Certificate & Audit Trail (Enterprise Standard)
    """
    signature = selectors.get_signature_by_certificate_id(certificate_id)
    if not signature:
        raise Http404("Certificate not found")

    document = signature.document
    if not document or not document.file:
        raise Http404("Document file not found")

    full_verify_url = request.build_absolute_uri(reverse('verify_certificate', args=[certificate_id]))
    try:
        stamped_pdf_bytes = stamp_signature_on_pdf(document.file, signature, verify_url=full_verify_url)
        response = HttpResponse(stamped_pdf_bytes, content_type='application/pdf')
        filename = sanitize_download_filename(f"signed_{signature.certificate_id}.pdf", default='signed_document.pdf')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        response['Cache-Control'] = 'private, no-store'
        return response
    except Exception as e:
        messages.error(request, f"ເກີດຂໍ້ຜິດພາດໃນການສ້າງໄຟລ໌ Stamped PDF: {str(e)}")
        return redirect('verify_certificate', certificate_id=certificate_id)



@login_required(login_url='/login/')
def request_signature_create(request, doc_id):
    """ສົ່ງຄຳຮ້ອງຂໍໃຫ້ສະມາຊິກໃນທີມເຂົ້າມາເຊັນເອກະສານ"""
    document = doc_selectors.get_document_by_id(doc_id, user=request.user)
    if not document:
        raise Http404("Document not found")

    if request.method == 'POST':
        form = SignatureRequestForm(request.POST, current_user=request.user)
        if form.is_valid():
            sig_req = signature_service.create_signature_request(
                document=document,
                requester=request.user,
                form=form,
                request=request
            )
            messages.success(request, f'ສົ່ງຄຳຮ້ອງຂໍລາຍເຊັນຫາ {sig_req.assigned_to.username} ສຳເລັດແລ້ວ!')
            return redirect('document_detail', pk=doc_id)
    else:
        form = SignatureRequestForm(current_user=request.user)

    return render(request, 'signatures/signature_request_create.html', {
        'document': document,
        'form': form
    })


@login_required(login_url='/login/')
@require_POST
def decline_signature_request(request, request_id):
    """ປະຕິເສດການເຊັນເອກະສານ"""
    sig_req = selectors.get_signature_request_by_id(request_id, request.user)
    if not sig_req:
        raise Http404("Signature request not found")

    signature_service.decline_signature_request(sig_req)
    messages.info(request, f'ປະຕິເສດການເຊັນເອກະສານ "{sig_req.document.title}" ແລ້ວ')
    return redirect('signature_dashboard')
