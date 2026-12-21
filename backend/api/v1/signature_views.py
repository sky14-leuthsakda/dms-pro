from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts import selectors as account_selectors
from api.pagination import StandardResultsSetPagination
from documents import policies
from documents import selectors as doc_selectors
from signatures import selectors as sig_selectors
from signatures.services import signature_service
from .serializers.signature_serializers import (
    DeclineSignatureActionSerializer,
    DocumentSignatureSerializer,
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

    def get(self, request):
        pending = sig_selectors.get_pending_signature_requests(request.user)
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(pending, request, view=self)
        serializer = SignatureRequestSerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)


class SentSignatureListAPIView(APIView):
    """List signature requests initiated by the authenticated user."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        sent = sig_selectors.get_user_sent_signature_requests(request.user)
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(sent, request, view=self)
        serializer = SignatureRequestSerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)


class SignatureRequestCreateAPIView(APIView):
    """Create a signature request assigning a Manager, CEO, or teammate to sign a document."""

    permission_classes = [IsAuthenticated]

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
        signature_data = serializer.validated_data['signature'].strip()
        signer_title = serializer.validated_data['signerTitle'].strip()
        signature_type = serializer.validated_data['signatureType']
        notes = serializer.validated_data['notes'].strip()

        if use_saved:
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

        if not signature_data:
            return _error_response(
                'missing_signature',
                'ກະລຸນາແຕ້ມ ຫຼື ເລືອກລາຍເຊັນກ່ອນຢືນຢັນ',
                status.HTTP_400_BAD_REQUEST,
            )

        doc_sig = signature_service.execute_document_signature(
            document=sig_req.document,
            user=request.user,
            signature_data=signature_data,
            signer_title=signer_title,
            signature_type=signature_type,
            notes=notes,
            request=request,
        )
        return Response(
            {
                'success': True,
                'signature': DocumentSignatureSerializer(doc_sig).data,
            },
            status=status.HTTP_200_OK,
        )


class DeclineSignatureRequestAPIView(APIView):
    """Decline an assigned pending signature request and log the audit event."""

    permission_classes = [IsAuthenticated]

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

    def get(self, request):
        saved_sig = sig_selectors.get_user_saved_signature(request.user)
        if not saved_sig:
            return Response({'signatureDataUrl': None, 'title': '', 'updatedAt': None}, status=status.HTTP_200_OK)
        return Response(SavedSignatureSerializer(saved_sig).data, status=status.HTTP_200_OK)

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

    def get(self, request, certificate_id):
        sig = sig_selectors.get_signature_by_certificate_id(certificate_id)
        if not sig or not policies.can_view_document(request.user, sig.document):
            return _error_response('not_found', 'Certificate not found.', status.HTTP_404_NOT_FOUND)
        return Response(DocumentSignatureSerializer(sig).data, status=status.HTTP_200_OK)


class SignerDirectoryAPIView(APIView):
    """List active colleagues eligible to receive signature requests."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        users = (
            User.objects.filter(is_active=True)
            .exclude(pk=request.user.pk)
            .select_related('profile__department')
            .prefetch_related('groups')
            .order_by('username')
        )
        return Response(SignerOptionSerializer(users, many=True).data, status=status.HTTP_200_OK)
