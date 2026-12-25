import mimetypes
import os

from django.contrib.auth.models import User
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import HttpResponse
from django.urls import NoReverseMatch, reverse
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts import selectors as account_selectors
from api.pagination import StandardResultsSetPagination
from documents import policies
from documents import selectors as doc_selectors
from documents.validators import sanitize_download_filename
from services.audit_service import log_enterprise_action
from services.pdf_service import stamp_signature_on_pdf
from signatures import policies as sig_policies
from signatures import selectors as sig_selectors
from signatures.services import signature_service
from .serializers.signature_serializers import (
    DeclineSignatureActionSerializer,
    DocumentSignatureSerializer,
    OrganizationStampPreviewResponseSerializer,
    OrganizationStampPreviewSerializer,
    OrganizationStampSerializer,
    PersonalSignatureSerializer,
    SavedSignatureSerializer,
    SignatureRequestCreateSerializer,
    SignatureRequestSerializer,
    SignDocumentActionSerializer,
    SignerOptionSerializer,
)


def _error_response(code, message, http_status, details=None):
    return Response(
        {'error': {'code': code, 'message': message, 'details': details or {}}},
        status=http_status,
    )


class PendingSignatureListAPIView(APIView):
    """List pending signature requests assigned to the authenticated user."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Signatures'], summary='List pending signature requests', responses={200: SignatureRequestSerializer(many=True)})
    def get(self, request):
        pending = sig_selectors.get_pending_signature_requests(request.user)
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(pending, request, view=self)
        serializer = SignatureRequestSerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)


class SentSignatureListAPIView(APIView):
    """List signature requests initiated by the authenticated user."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Signatures'], summary='List sent signature requests', responses={200: SignatureRequestSerializer(many=True)})
    def get(self, request):
        sent = sig_selectors.get_user_sent_signature_requests(request.user)
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(sent, request, view=self)
        serializer = SignatureRequestSerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)


class SignatureRequestCreateAPIView(APIView):
    """Create a signature request assigning a Manager, CEO, or teammate to sign a document."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Signatures'], summary='Create signature request for document', request=SignatureRequestCreateSerializer, responses={201: SignatureRequestSerializer})
    def post(self, request, pk):
        document = doc_selectors.get_document_by_id(pk, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)

        serializer = SignatureRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        assignee_id = serializer.validated_data['assignedTo']
        if assignee_id == request.user.pk:
            return _error_response(
                'invalid_assignee',
                'Cannot assign a signature request to yourself.',
                status.HTTP_400_BAD_REQUEST,
            )

        assignee = account_selectors.get_user_by_id(assignee_id)
        if not assignee or not assignee.is_active:
            return _error_response(
                'invalid_assignee',
                'Assigned signer does not exist or is inactive.',
                status.HTTP_400_BAD_REQUEST,
            )

        sig_req = signature_service.create_signature_request_for_assignee(
            document=document,
            requester=request.user,
            assigned_to=assignee,
            message=serializer.validated_data['message'],
            request=request,
        )
        return Response(
            SignatureRequestSerializer(sig_req, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class SignSignatureRequestAPIView(APIView):
    """Execute a digital signature on an assigned pending signature request."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Signatures'], summary='Sign assigned document request', request=SignDocumentActionSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request, request_id):
        sig_req = sig_selectors.get_signature_request_detail(request_id)
        if not sig_req:
            return _error_response('not_found', 'Signature request not found.', status.HTTP_404_NOT_FOUND)

        if sig_req.assigned_to_id != request.user.pk:
            return _error_response(
                'permission_denied',
                'You are not assigned to sign this request.',
                status.HTTP_403_FORBIDDEN,
            )

        if sig_req.status != 'pending':
            return _error_response(
                'invalid_state',
                f'Signature request is already {sig_req.status}.',
                status.HTTP_400_BAD_REQUEST,
            )

        serializer = SignDocumentActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        use_saved = serializer.validated_data['useSaved']
        personal_sig_id = serializer.validated_data.get('personalSignatureId')
        stamp_id = serializer.validated_data.get('stampId')
        signature_data = serializer.validated_data['signature'].strip()
        signer_title = serializer.validated_data['signerTitle'].strip()
        signature_type = serializer.validated_data['signatureType']
        notes = serializer.validated_data['notes'].strip()

        personal_sig = None
        if personal_sig_id is not None:
            personal_sig = sig_selectors.get_personal_signature_by_id(personal_sig_id, user=request.user)
            if not personal_sig:
                return _error_response(
                    'invalid_personal_signature',
                    'Personal signature not found.',
                    status.HTTP_400_BAD_REQUEST,
                )

        if use_saved and personal_sig is None:
            saved_sig = sig_selectors.get_user_saved_signature(request.user)
            if not saved_sig or not saved_sig.signature_data_url:
                return _error_response(
                    'no_saved_signature',
                    'No saved profile signature found.',
                    status.HTTP_400_BAD_REQUEST,
                )
            signature_data = saved_sig.signature_data_url
            signature_type = 'saved'
            if not signer_title:
                signer_title = saved_sig.title

        if not signature_data and personal_sig is None:
            return _error_response(
                'missing_signature',
                'ກະລຸນາແຕ້ມ ຫຼື ເລືອກລາຍເຊັນກ່ອນຢືນຢັນ',
                status.HTTP_400_BAD_REQUEST,
            )

        stamp = None
        if stamp_id is not None:
            stamp = sig_selectors.get_stamp_by_id(stamp_id)
            if not stamp:
                return _error_response(
                    'invalid_stamp',
                    'Organization stamp not found.',
                    status.HTTP_400_BAD_REQUEST,
                )
            if not sig_policies.can_manage_stamps(request.user, stamp):
                return _error_response(
                    'permission_denied',
                    'Only CEO or Admin users may apply organization stamps.',
                    status.HTTP_403_FORBIDDEN,
                )
            if not stamp.is_active:
                return _error_response(
                    'invalid_stamp',
                    'Selected organization stamp is inactive.',
                    status.HTTP_400_BAD_REQUEST,
                )
            if not sig_policies.can_use_stamp(request.user, stamp, document=sig_req.document):
                return _error_response(
                    'stamp_department_mismatch',
                    'Department stamp does not match the document department.',
                    status.HTTP_400_BAD_REQUEST,
                )

        try:
            doc_sig = signature_service.execute_document_signature(
                document=sig_req.document,
                user=request.user,
                signature_data=signature_data,
                signer_title=signer_title,
                signature_type=signature_type,
                notes=notes,
                request=request,
                personal_signature=personal_sig,
                stamp=stamp,
            )
        except DjangoPermissionDenied as exc:
            return _error_response('permission_denied', str(exc), status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            return _error_response('validation_error', 'Validation failed.', status.HTTP_400_BAD_REQUEST, exc.message_dict if hasattr(exc, 'message_dict') else {'detail': exc.messages})

        return Response(
            {
                'success': True,
                'signature': DocumentSignatureSerializer(doc_sig, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class DeclineSignatureRequestAPIView(APIView):
    """Decline an assigned pending signature request and log the audit event."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Signatures'], summary='Decline assigned signature request', request=DeclineSignatureActionSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request, request_id):
        sig_req = sig_selectors.get_signature_request_detail(request_id)
        if not sig_req:
            return _error_response('not_found', 'Signature request not found.', status.HTTP_404_NOT_FOUND)

        if sig_req.assigned_to_id != request.user.pk:
            return _error_response(
                'permission_denied',
                'You are not assigned to decline this request.',
                status.HTTP_403_FORBIDDEN,
            )

        if sig_req.status != 'pending':
            return _error_response(
                'invalid_state',
                f'Signature request is already {sig_req.status}.',
                status.HTTP_400_BAD_REQUEST,
            )

        serializer = DeclineSignatureActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = signature_service.decline_signature_request(
            sig_req,
            user=request.user,
            reason=serializer.validated_data['reason'],
            request=request,
        )
        return Response(
            {
                'success': True,
                'request': SignatureRequestSerializer(updated, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class SavedSignatureAPIView(APIView):
    """Retrieve or save the authenticated user's reusable profile signature."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Signatures'], summary='Get legacy saved profile signature', responses={200: SavedSignatureSerializer})
    def get(self, request):
        saved_sig = sig_selectors.get_user_saved_signature(request.user)
        if not saved_sig:
            return Response({'signatureDataUrl': None, 'title': '', 'updatedAt': None}, status=status.HTTP_200_OK)
        return Response(SavedSignatureSerializer(saved_sig).data, status=status.HTTP_200_OK)

    @extend_schema(tags=['Signatures'], summary='Save legacy profile signature', request=SavedSignatureSerializer, responses={200: SavedSignatureSerializer})
    def put(self, request):
        serializer = SavedSignatureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        saved_sig = signature_service.save_user_signature(
            user=request.user,
            signature_data=serializer.validated_data['signature_data_url'],
            title=serializer.validated_data.get('title', ''),
        )
        return Response(SavedSignatureSerializer(saved_sig).data, status=status.HTTP_200_OK)


class CertificateVerifyAPIView(APIView):
    """Verify cryptographic signature certificate integrity for permitted viewers."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Signatures'], summary='Verify digital signature certificate', responses={200: DocumentSignatureSerializer})
    def get(self, request, certificate_id):
        sig = sig_selectors.get_signature_by_certificate_id(certificate_id)
        if not sig or not policies.can_view_document(request.user, sig.document):
            return _error_response('not_found', 'Certificate not found.', status.HTTP_404_NOT_FOUND)
        return Response(DocumentSignatureSerializer(sig).data, status=status.HTTP_200_OK)


class SignerDirectoryAPIView(APIView):
    """List active colleagues eligible to receive signature requests."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Signatures'], summary='List active signers directory', responses={200: SignerOptionSerializer(many=True)})
    def get(self, request):
        users = (
            User.objects.filter(is_active=True)
            .exclude(pk=request.user.pk)
            .select_related('profile__department')
            .prefetch_related('groups')
            .order_by('username')
        )
        return Response(SignerOptionSerializer(users, many=True).data, status=status.HTTP_200_OK)


class CertificatePDFDownloadAPIView(APIView):
    """Generate and stream a stamped Certificate of Digital Signature PDF for permitted viewers."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Signatures'], summary='Download stamped certificate PDF', responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
    def get(self, request, certificate_id):
        sig = sig_selectors.get_signature_by_certificate_id(certificate_id)
        if not sig or not policies.can_view_document(request.user, sig.document):
            return _error_response('not_found', 'Certificate not found.', status.HTTP_404_NOT_FOUND)

        if not sig.document or not sig.document.file:
            return _error_response('not_found', 'Document file not found.', status.HTTP_404_NOT_FOUND)

        try:
            verify_path = reverse('verify_certificate', args=[certificate_id])
            verify_url = request.build_absolute_uri(verify_path)
        except NoReverseMatch:
            verify_url = request.build_absolute_uri(f'/signatures/verify/{certificate_id}/')

        pdf_bytes = stamp_signature_on_pdf(sig.document.file, sig, verify_url=verify_url)
        log_enterprise_action(
            request.user,
            'download',
            sig.document,
            request,
            f'ດາວໂຫຼດ Stamped Certificate PDF (Cert: {sig.certificate_id})',
        )

        is_inline = request.query_params.get('download', '1') == '0'
        disposition = 'inline' if is_inline else 'attachment'
        filename = sanitize_download_filename(
            f'signed_{sig.certificate_id}.pdf',
            default='signed_certificate.pdf',
        )
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = f'{disposition}; filename="{filename}"'
        response['Cache-Control'] = 'private, no-store'
        return response


class PersonalSignatureListCreateAPIView(APIView):
    """List or create reusable personal signature images for the authenticated user."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(tags=['Personal Signatures'], summary='List personal signatures', responses={200: PersonalSignatureSerializer(many=True)})
    def get(self, request):
        sigs = sig_selectors.get_user_personal_signatures(request.user)
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(sigs, request, view=self)
        serializer = PersonalSignatureSerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)

    @extend_schema(tags=['Personal Signatures'], summary='Create personal signature', request=PersonalSignatureSerializer, responses={201: PersonalSignatureSerializer})
    def post(self, request):
        serializer = PersonalSignatureSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data

        try:
            personal_sig = signature_service.create_personal_signature(
                user=request.user,
                name=validated['name'],
                title=validated.get('title', ''),
                image_file=validated.get('image'),
                signature_data_url=validated.get('signatureDataUrl', ''),
                is_default=validated.get('is_default', False),
            )
        except DjangoPermissionDenied as exc:
            return _error_response('permission_denied', str(exc), status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            details = exc.message_dict if hasattr(exc, 'message_dict') else {'detail': exc.messages}
            return _error_response('validation_error', 'Validation failed.', status.HTTP_400_BAD_REQUEST, details)

        return Response(
            PersonalSignatureSerializer(personal_sig, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class PersonalSignatureDetailAPIView(APIView):
    """Retrieve, update, or delete an owned PersonalSignature."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(tags=['Personal Signatures'], summary='Get personal signature', responses={200: PersonalSignatureSerializer})
    def get(self, request, pk):
        personal_sig = sig_selectors.get_personal_signature_by_id(pk, user=request.user)
        if not personal_sig:
            return _error_response('not_found', 'Personal signature not found.', status.HTTP_404_NOT_FOUND)
        return Response(
            PersonalSignatureSerializer(personal_sig, context={'request': request}).data,
            status=status.HTTP_200_OK,
        )

    @extend_schema(tags=['Personal Signatures'], summary='Update personal signature', request=PersonalSignatureSerializer, responses={200: PersonalSignatureSerializer})
    def patch(self, request, pk):
        personal_sig = sig_selectors.get_personal_signature_by_id(pk, user=request.user)
        if not personal_sig:
            return _error_response('not_found', 'Personal signature not found.', status.HTTP_404_NOT_FOUND)

        serializer = PersonalSignatureSerializer(
            personal_sig,
            data=request.data,
            partial=True,
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data

        try:
            updated = signature_service.update_personal_signature(
                personal_sig=personal_sig,
                user=request.user,
                name=validated.get('name'),
                title=validated.get('title'),
                image_file=validated.get('image'),
                signature_data_url=validated.get('signatureDataUrl'),
                is_default=validated.get('is_default'),
            )
        except DjangoPermissionDenied as exc:
            return _error_response('permission_denied', str(exc), status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            details = exc.message_dict if hasattr(exc, 'message_dict') else {'detail': exc.messages}
            return _error_response('validation_error', 'Validation failed.', status.HTTP_400_BAD_REQUEST, details)

        return Response(
            PersonalSignatureSerializer(updated, context={'request': request}).data,
            status=status.HTTP_200_OK,
        )

    @extend_schema(tags=['Personal Signatures'], summary='Delete personal signature', responses={200: OpenApiTypes.OBJECT})
    def delete(self, request, pk):
        personal_sig = sig_selectors.get_personal_signature_by_id(pk, user=request.user)
        if not personal_sig:
            return _error_response('not_found', 'Personal signature not found.', status.HTTP_404_NOT_FOUND)

        try:
            signature_service.delete_personal_signature(personal_sig, request.user)
        except DjangoPermissionDenied as exc:
            return _error_response('permission_denied', str(exc), status.HTTP_403_FORBIDDEN)

        return Response({'success': True}, status=status.HTTP_200_OK)


class PersonalSignatureImageAPIView(APIView):
    """Decrypt and stream the owner's PersonalSignature image."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Personal Signatures'], summary='Stream personal signature image', responses={(200, 'image/png'): OpenApiTypes.BINARY})
    def get(self, request, pk):
        personal_sig = sig_selectors.get_personal_signature_by_id(pk, user=request.user)
        if not personal_sig or not personal_sig.image:
            return _error_response('not_found', 'Personal signature not found.', status.HTTP_404_NOT_FOUND)

        raw_bytes = signature_service.read_personal_signature_image_bytes(personal_sig)
        raw_name = os.path.basename(personal_sig.image.name)
        content_type, _ = mimetypes.guess_type(raw_name)
        filename = sanitize_download_filename(raw_name, default=f'personal_signature_{pk}.png')
        response = HttpResponse(raw_bytes, content_type=content_type or 'image/png')
        response['Content-Disposition'] = f'inline; filename="{filename}"'
        response['Cache-Control'] = 'private, no-store'
        return response


class OrganizationStampPreviewAPIView(APIView):
    """Preview circular background-removed stamp extraction without saving (CEO/Admin only)."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(
        tags=['Organization Stamps'],
        summary='Preview circular stamp extraction (CEO/Admin)',
        request=OrganizationStampPreviewSerializer,
        responses={200: OrganizationStampPreviewResponseSerializer},
    )
    def post(self, request):
        if not sig_policies.can_manage_stamps(request.user):
            return _error_response(
                'permission_denied',
                'Only CEO or Admin users may manage organization stamps.',
                status.HTTP_403_FORBIDDEN,
            )

        serializer = OrganizationStampPreviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            preview = signature_service.preview_circular_stamp_image(
                user=request.user,
                image_file=serializer.validated_data['image'],
            )
        except DjangoPermissionDenied as exc:
            return _error_response('permission_denied', str(exc), status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            details = exc.message_dict if hasattr(exc, 'message_dict') else {'detail': exc.messages}
            return _error_response('validation_error', 'Validation failed.', status.HTTP_400_BAD_REQUEST, details)

        return Response(preview, status=status.HTTP_200_OK)


class OrganizationStampListCreateAPIView(APIView):
    """List or create department/company stamps (CEO and Admin only)."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(tags=['Organization Stamps'], summary='List organization/department stamps (CEO/Admin)', responses={200: OrganizationStampSerializer(many=True)})
    def get(self, request):
        if not sig_policies.can_view_stamps(request.user):
            return _error_response(
                'permission_denied',
                'Only CEO or Admin users may access organization stamps.',
                status.HTTP_403_FORBIDDEN,
            )

        stamp_type = request.query_params.get('stamp_type', '').strip() or None
        department_id = request.query_params.get('department', '').strip() or None
        active_param = request.query_params.get('active', '').strip().lower()
        if active_param in ('1', 'true', 'yes'):
            active_only = True
        elif active_param in ('0', 'false', 'no'):
            active_only = False
        else:
            active_only = None

        stamps = sig_selectors.get_organization_stamps(
            stamp_type=stamp_type,
            department_id=department_id,
            active_only=active_only,
        )
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(stamps, request, view=self)
        serializer = OrganizationStampSerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)

    @extend_schema(tags=['Organization Stamps'], summary='Create organization/department stamp (CEO/Admin)', request=OrganizationStampSerializer, responses={201: OrganizationStampSerializer})
    def post(self, request):
        if not sig_policies.can_manage_stamps(request.user):
            return _error_response(
                'permission_denied',
                'Only CEO or Admin users may manage organization stamps.',
                status.HTTP_403_FORBIDDEN,
            )

        serializer = OrganizationStampSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data

        try:
            stamp = signature_service.create_organization_stamp(
                user=request.user,
                name=validated['name'],
                stamp_type=validated['stamp_type'],
                image_file=validated['image'],
                department=validated.get('department'),
                is_active=validated.get('is_active', True),
            )
        except DjangoPermissionDenied as exc:
            return _error_response('permission_denied', str(exc), status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            details = exc.message_dict if hasattr(exc, 'message_dict') else {'detail': exc.messages}
            return _error_response('validation_error', 'Validation failed.', status.HTTP_400_BAD_REQUEST, details)

        return Response(
            OrganizationStampSerializer(stamp, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class OrganizationStampDetailAPIView(APIView):
    """Retrieve, update, or delete an OrganizationStamp (CEO and Admin only)."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(tags=['Organization Stamps'], summary='Get organization stamp (CEO/Admin)', responses={200: OrganizationStampSerializer})
    def get(self, request, pk):
        if not sig_policies.can_view_stamps(request.user):
            return _error_response(
                'permission_denied',
                'Only CEO or Admin users may access organization stamps.',
                status.HTTP_403_FORBIDDEN,
            )
        stamp = sig_selectors.get_stamp_by_id(pk)
        if not stamp:
            return _error_response('not_found', 'Organization stamp not found.', status.HTTP_404_NOT_FOUND)
        return Response(
            OrganizationStampSerializer(stamp, context={'request': request}).data,
            status=status.HTTP_200_OK,
        )

    @extend_schema(tags=['Organization Stamps'], summary='Update organization stamp (CEO/Admin)', request=OrganizationStampSerializer, responses={200: OrganizationStampSerializer})
    def patch(self, request, pk):
        if not sig_policies.can_manage_stamps(request.user):
            return _error_response(
                'permission_denied',
                'Only CEO or Admin users may manage organization stamps.',
                status.HTTP_403_FORBIDDEN,
            )
        stamp = sig_selectors.get_stamp_by_id(pk)
        if not stamp:
            return _error_response('not_found', 'Organization stamp not found.', status.HTTP_404_NOT_FOUND)

        serializer = OrganizationStampSerializer(
            stamp,
            data=request.data,
            partial=True,
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data

        update_kwargs = {
            'stamp': stamp,
            'user': request.user,
            'name': validated.get('name'),
            'stamp_type': validated.get('stamp_type'),
            'image_file': validated.get('image'),
            'is_active': validated.get('is_active'),
        }
        if 'department' in validated:
            update_kwargs['department'] = validated['department']

        try:
            updated = signature_service.update_organization_stamp(**update_kwargs)
        except DjangoPermissionDenied as exc:
            return _error_response('permission_denied', str(exc), status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            details = exc.message_dict if hasattr(exc, 'message_dict') else {'detail': exc.messages}
            return _error_response('validation_error', 'Validation failed.', status.HTTP_400_BAD_REQUEST, details)

        return Response(
            OrganizationStampSerializer(updated, context={'request': request}).data,
            status=status.HTTP_200_OK,
        )

    @extend_schema(tags=['Organization Stamps'], summary='Delete organization stamp (CEO/Admin)', responses={200: OpenApiTypes.OBJECT})
    def delete(self, request, pk):
        if not sig_policies.can_manage_stamps(request.user):
            return _error_response(
                'permission_denied',
                'Only CEO or Admin users may manage organization stamps.',
                status.HTTP_403_FORBIDDEN,
            )
        stamp = sig_selectors.get_stamp_by_id(pk)
        if not stamp:
            return _error_response('not_found', 'Organization stamp not found.', status.HTTP_404_NOT_FOUND)

        try:
            signature_service.delete_organization_stamp(stamp, request.user)
        except DjangoPermissionDenied as exc:
            return _error_response('permission_denied', str(exc), status.HTTP_403_FORBIDDEN)

        return Response({'success': True}, status=status.HTTP_200_OK)


class OrganizationStampImageAPIView(APIView):
    """Decrypt and stream an OrganizationStamp image (CEO and Admin only)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Organization Stamps'], summary='Stream organization stamp image (CEO/Admin)', responses={(200, 'image/png'): OpenApiTypes.BINARY})
    def get(self, request, pk):
        if not sig_policies.can_view_stamps(request.user):
            return _error_response(
                'permission_denied',
                'Only CEO or Admin users may access organization stamps.',
                status.HTTP_403_FORBIDDEN,
            )
        stamp = sig_selectors.get_stamp_by_id(pk)
        if not stamp or not stamp.image:
            return _error_response('not_found', 'Organization stamp not found.', status.HTTP_404_NOT_FOUND)

        raw_bytes = signature_service.read_stamp_image_bytes(stamp)
        raw_name = os.path.basename(stamp.image.name)
        content_type, _ = mimetypes.guess_type(raw_name)
        filename = sanitize_download_filename(raw_name, default=f'organization_stamp_{pk}.png')
        response = HttpResponse(raw_bytes, content_type=content_type or 'image/png')
        response['Content-Disposition'] = f'inline; filename="{filename}"'
        response['Cache-Control'] = 'private, no-store'
        return response
