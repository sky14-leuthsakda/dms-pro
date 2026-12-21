import mimetypes

from django.db.models import Count
from django.http import HttpResponse
from drf_spectacular.utils import OpenApiParameter, OpenApiTypes, extend_schema
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from api.pagination import StandardResultsSetPagination
from api.permissions import IsAdminOrManager
from documents import policies, selectors
from documents.models import Category, DocumentFavorite, Tag
from documents.forms import DocumentForm
from documents.services import comment_service, document_service, share_service, version_service
from documents.validators import sanitize_download_filename
from services.audit_service import log_enterprise_action
from signatures import selectors as sig_selectors
from signatures.models import SignatureRequest
from .serializers.auth_serializers import UserProfileSerializer
from .serializers.document_serializers import (
    AuditLogSerializer,
    CategorySerializer,
    DocumentCommentCreateSerializer,
    DocumentCommentSerializer,
    DocumentDetailSerializer,
    DocumentShareCreateSerializer,
    DocumentSummarySerializer,
    DocumentTemplateSerializer,
    TagSerializer,
)
from .serializers.notification_serializers import NotificationSerializer
from .serializers.signature_serializers import SignatureRequestSerializer


def _error_response(code, message, http_status, details=None):
    return Response(
        {'error': {'code': code, 'message': message, 'details': details or {}}},
        status=http_status,
    )


def _document_list_context(user, docs):
    """Precompute favorite and pending-signature IDs in bulk for the given page of documents."""
    doc_ids = [doc.pk for doc in docs] if docs else []
    if not doc_ids:
        return {
            'favorite_ids': set(),
            'pending_signature_doc_ids': set(),
        }

    favorite_ids = set(
        DocumentFavorite.objects.filter(
            user=user,
            document_id__in=doc_ids,
        ).values_list('document_id', flat=True)
    )
    pending_signature_doc_ids = set(
        SignatureRequest.objects.filter(
            assigned_to=user,
            status='pending',
            document_id__in=doc_ids,
        ).values_list('document_id', flat=True)
    )
    return {
        'favorite_ids': favorite_ids,
        'pending_signature_doc_ids': pending_signature_doc_ids,
    }


def _apply_space_filter(documents, user, space):
    """Apply Space Scope filter tab (personal, department, public)."""
    if space == 'personal':
        return documents.filter(uploaded_by=user)
    if space == 'department':
        dept_id = policies.get_user_department_id(user)
        return documents.filter(department_id=dept_id) if dept_id is not None else documents.none()
    if space == 'public':
        return documents.filter(confidentiality='public')
    return documents


class DocumentListAPIView(APIView):
    """Return a paginated, server-filtered, Space-Scoped document list."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Documents'],
        summary='List Space-Scoped documents',
        parameters=[
            OpenApiParameter('search', OpenApiTypes.STR, description='Search title, description, or extracted text'),
            OpenApiParameter('space', OpenApiTypes.STR, description='Filter by Space Scope: personal, department, public'),
            OpenApiParameter('category', OpenApiTypes.INT, description='Filter by category ID'),
            OpenApiParameter('status', OpenApiTypes.STR, description='Filter by status: draft, review, approved, archived'),
            OpenApiParameter('confidentiality', OpenApiTypes.STR, description='Filter by confidentiality level'),
            OpenApiParameter('tab', OpenApiTypes.STR, description='all or favorites'),
        ],
        responses={200: DocumentSummarySerializer(many=True)},
    )
    def get(self, request):
        query = (request.query_params.get('search') or request.query_params.get('q') or '').strip()
        category_id = request.query_params.get('category', '').strip()
        status_filter = request.query_params.get('status', '').strip()
        confidentiality_filter = request.query_params.get('confidentiality', '').strip()
        tag_id = request.query_params.get('tag', '').strip()
        file_type = request.query_params.get('file_type', '').strip()
        sort = request.query_params.get('sort', 'newest').strip()
        tab = request.query_params.get('tab', 'all').strip()
        space = request.query_params.get('space', '').strip()

        documents = selectors.filter_documents(
            user=request.user,
            query=query,
            category_id=category_id,
            status_filter=status_filter,
            confidentiality_filter=confidentiality_filter,
            tag_id=tag_id,
            file_type=file_type,
            sort=sort,
            tab=tab,
        )
        if space:
            documents = _apply_space_filter(documents, request.user, space)

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(documents, request, view=self)
        context = _document_list_context(request.user, page)
        context['request'] = request
        serializer = DocumentSummarySerializer(page, many=True, context=context)
        return paginator.get_paginated_response(serializer.data)


class DocumentUploadAPIView(APIView):
    """Handle encrypted document upload with server-side validation and audit logging."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(
        tags=['Documents'],
        summary='Upload a new encrypted document',
        request={
            'multipart/form-data': {
                'type': 'object',
                'properties': {
                    'title': {'type': 'string'},
                    'description': {'type': 'string'},
                    'file': {'type': 'string', 'format': 'binary'},
                    'category': {'type': 'integer'},
                    'status': {'type': 'string'},
                    'confidentiality': {'type': 'string'},
                    'department': {'type': 'integer'},
                },
                'required': ['title', 'file'],
            }
        },
        responses={201: DocumentDetailSerializer},
    )
    def post(self, request):
        if not policies.can_upload_document(request.user):
            return _error_response('permission_denied', 'ທ່ານບໍ່ມີສິດອັບໂຫຼດເອກະສານ', status.HTTP_403_FORBIDDEN)

        form_data = request.data.copy()
        if not form_data.get('status'):
            form_data['status'] = 'approved'
        if not form_data.get('confidentiality'):
            form_data['confidentiality'] = 'internal'

        form = DocumentForm(form_data, request.FILES)
        if not form.is_valid():
            return _error_response('validation_error', 'Validation failed.', status.HTTP_400_BAD_REQUEST, form.errors)

        uploaded_file = request.FILES.get('file')
        document = document_service.create_document(
            form=form,
            user=request.user,
            uploaded_file=uploaded_file,
            request=request,
        )

        # Restrict non-admin uploaders to their own department or org-wide space.
        requested_dept_id = request.data.get('department')
        if requested_dept_id and policies.is_admin(request.user):
            document.department_id = requested_dept_id
            document.save(update_fields=['department'])

        serializer = DocumentDetailSerializer(document, context={'request': request})
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class DocumentDetailAPIView(APIView):
    """Retrieve, update, or soft-delete a single permitted document."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Documents'], summary='Get document details', responses={200: DocumentDetailSerializer})
    def get(self, request, pk):
        document = selectors.get_document_detail(pk, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)
        serializer = DocumentDetailSerializer(document, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(tags=['Documents'], summary='Update document metadata or upload a new version', request=OpenApiTypes.OBJECT, responses={200: DocumentDetailSerializer})
    def patch(self, request, pk):
        document = selectors.get_document_by_id(pk, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)
        if not policies.can_edit_document(request.user, document):
            return _error_response('permission_denied', 'ທ່ານບໍ່ມີສິດແກ້ໄຂເອກະສານນີ້', status.HTTP_403_FORBIDDEN)

        if 'tags' in request.data:
            tags_value = (
                request.data.getlist('tags')
                if hasattr(request.data, 'getlist')
                else request.data.get('tags')
            )
        else:
            tags_value = list(document.tags.values_list('id', flat=True))

        data = {
            'title': request.data.get('title', document.title),
            'description': request.data.get('description', document.description),
            'category': request.data.get('category', document.category_id or ''),
            'status': request.data.get('status', document.status),
            'confidentiality': request.data.get('confidentiality', document.confidentiality),
            'tags': tags_value,
        }
        form = DocumentForm(data, request.FILES, instance=document)
        if not form.is_valid():
            return _error_response('validation_error', 'Validation failed.', status.HTTP_400_BAD_REQUEST, form.errors)

        new_file = request.FILES.get('file')
        version_note = request.data.get('versionNote', '')
        updated = document_service.update_document(
            document=document,
            form=form,
            new_file=new_file,
            version_note=version_note,
            user=request.user,
            request=request,
        )
        serializer = DocumentDetailSerializer(updated, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(tags=['Documents'], summary='Soft-delete document to trash', responses={200: OpenApiTypes.OBJECT})
    def delete(self, request, pk):
        document = selectors.get_document_by_id(pk, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)
        if not policies.can_edit_document(request.user, document):
            return _error_response('permission_denied', 'ທ່ານບໍ່ມີສິດລົບເອກະສານນີ້', status.HTTP_403_FORBIDDEN)

        document_service.soft_delete_document(document, request.user, request)
        return Response({'success': True}, status=status.HTTP_200_OK)


class DocumentFileServeAPIView(APIView):
    """Decrypt and stream a permitted document file for preview or download."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Documents'],
        summary='Stream or download decrypted document file',
        parameters=[OpenApiParameter('download', OpenApiTypes.STR, description='Pass "1" for Content-Disposition: attachment')],
        responses={(200, 'application/octet-stream'): OpenApiTypes.BINARY},
    )
    def get(self, request, pk):
        document = selectors.get_document_by_id(pk, include_deleted=True, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)

        is_download = request.query_params.get('download', '0') == '1'
        file_content = document_service.serve_document_content(
            document=document,
            is_download=is_download,
            user=request.user,
            request=request,
        )
        content_type, _ = mimetypes.guess_type(document.filename())
        response = HttpResponse(file_content, content_type=content_type or 'application/octet-stream')
        disposition = 'attachment' if is_download else 'inline'
        safe_filename = sanitize_download_filename(document.filename(), default='document')
        response['Content-Disposition'] = f'{disposition}; filename="{safe_filename}"'
        response['Cache-Control'] = 'private, no-store'
        return response


class DocumentVersionFileServeAPIView(APIView):
    """Decrypt and stream a specific historical DocumentVersion file for permitted viewers."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Documents'],
        summary='Stream or download historical document version file',
        parameters=[OpenApiParameter('download', OpenApiTypes.STR, description='Pass "1" for attachment download')],
        responses={(200, 'application/octet-stream'): OpenApiTypes.BINARY},
    )
    def get(self, request, pk, version_id):
        document = selectors.get_document_by_id(pk, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)

        version = document.versions.filter(pk=version_id).first()
        if not version or not version.file:
            return _error_response('not_found', 'Document version not found.', status.HTTP_404_NOT_FOUND)

        is_download = request.query_params.get('download', '0') == '1'
        file_content = version_service.read_version_file_content(version)
        action = 'download' if is_download else 'preview'
        action_verb = 'ດາວໂຫຼດ' if is_download else 'ເບິ່ງ'
        log_enterprise_action(
            request.user,
            action,
            document,
            request,
            f'{action_verb}ສະບັບເກົ່າ v{version.version_number} ຂອງ: {document.title}',
        )

        raw_name = version.filename()
        content_type, _ = mimetypes.guess_type(raw_name)
        disposition = 'attachment' if is_download else 'inline'
        safe_filename = sanitize_download_filename(raw_name, default=f'version_{version.version_number}')
        response = HttpResponse(file_content, content_type=content_type or 'application/octet-stream')
        response['Content-Disposition'] = f'{disposition}; filename="{safe_filename}"'
        response['Cache-Control'] = 'private, no-store'
        return response


class DashboardSummaryAPIView(APIView):
    """Return a Space-Scoped home dashboard summary for the authenticated mobile or web user."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Dashboard'], summary='Get mobile home dashboard summary', responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        user = request.user
        scoped_docs = policies.scope_documents_for_user(user)
        dept_id = policies.get_user_department_id(user)

        accessible_documents = scoped_docs.count()
        personal_documents = scoped_docs.filter(uploaded_by=user).count()
        department_documents = scoped_docs.filter(department_id=dept_id).count() if dept_id is not None else 0
        public_documents = scoped_docs.filter(confidentiality='public').count()

        pending_requests_qs = sig_selectors.get_pending_signature_requests(user)
        pending_signatures = pending_requests_qs.count()
        sent_signature_requests = sig_selectors.get_user_sent_signature_requests(user).count()
        unread_notifications = selectors.get_unread_notification_count(user)
        templates_count = policies.scope_templates_for_user(user).count()

        recent_documents = list(
            scoped_docs.select_related('category', 'department', 'uploaded_by')
            .prefetch_related('tags')
            .order_by('-updated_at')[:5]
        )
        recent_doc_context = _document_list_context(user, recent_documents)
        recent_doc_context['request'] = request

        pending_requests = list(pending_requests_qs[:5])
        recent_notifications = list(selectors.get_user_notifications(user)[:5])

        return Response(
            {
                'user': UserProfileSerializer(user, context={'request': request}).data,
                'counts': {
                    'accessibleDocuments': accessible_documents,
                    'personalDocuments': personal_documents,
                    'departmentDocuments': department_documents,
                    'publicDocuments': public_documents,
                    'pendingSignatures': pending_signatures,
                    'sentSignatureRequests': sent_signature_requests,
                    'unreadNotifications': unread_notifications,
                    'templatesCount': templates_count,
                },
                'recentDocuments': DocumentSummarySerializer(
                    recent_documents,
                    many=True,
                    context=recent_doc_context,
                ).data,
                'pendingSignatureRequests': SignatureRequestSerializer(
                    pending_requests,
                    many=True,
                    context={'request': request},
                ).data,
                'recentNotifications': NotificationSerializer(
                    recent_notifications,
                    many=True,
                    context={'request': request},
                ).data,
            },
            status=status.HTTP_200_OK,
        )


class DocumentCategoryListAPIView(APIView):
    """List categories with document counts scoped to the current user."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Documents'], summary='List document categories', responses={200: CategorySerializer(many=True)})
    def get(self, request):
        scoped_docs = policies.scope_documents_for_user(request.user)
        raw_counts = (
            scoped_docs.exclude(category__isnull=True)
            .values('category_id')
            .annotate(total=Count('id', distinct=True))
        )
        counts_map = {row['category_id']: row['total'] for row in raw_counts}
        categories = Category.objects.all().order_by('name')
        serializer = CategorySerializer(categories, many=True, context={'category_counts': counts_map})
        return Response(serializer.data, status=status.HTTP_200_OK)


class DocumentTagListAPIView(APIView):
    """List tags with document counts scoped to the current user."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Documents'], summary='List document tags', responses={200: TagSerializer(many=True)})
    def get(self, request):
        scoped_docs = policies.scope_documents_for_user(request.user)
        raw_counts = (
            scoped_docs.exclude(tags__isnull=True)
            .values('tags')
            .annotate(total=Count('id', distinct=True))
        )
        counts_map = {row['tags']: row['total'] for row in raw_counts}
        tags = Tag.objects.all().order_by('name')
        serializer = TagSerializer(tags, many=True, context={'tag_counts': counts_map})
        return Response(serializer.data, status=status.HTTP_200_OK)


class DocumentFavoriteToggleAPIView(APIView):
    """Toggle favorite bookmark status on a permitted document."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Documents'], summary='Toggle document favorite', request=None, responses={200: OpenApiTypes.OBJECT})
    def post(self, request, pk):
        document = selectors.get_document_by_id(pk, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)

        favorited, total_favorites = document_service.toggle_document_favorite(document, request.user)
        return Response({'favorited': favorited, 'totalFavorites': total_favorites}, status=status.HTTP_200_OK)


class DocumentCommentCreateAPIView(APIView):
    """Add an internal comment to a permitted document and record an audit log entry."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Documents'], summary='Add document comment', request=DocumentCommentCreateSerializer, responses={201: DocumentCommentSerializer})
    def post(self, request, pk):
        document = selectors.get_document_by_id(pk, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)

        serializer = DocumentCommentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        comment = comment_service.add_document_comment(
            document=document,
            user=request.user,
            text=serializer.validated_data['comment'],
            request=request,
        )
        return Response(DocumentCommentSerializer(comment).data, status=status.HTTP_201_CREATED)


class DocumentCommentDeleteAPIView(APIView):
    """Delete a document comment when the requester is the author or an admin."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Documents'], summary='Delete document comment', responses={200: OpenApiTypes.OBJECT})
    def delete(self, request, comment_id):
        comment = selectors.get_document_comment_by_id(comment_id)
        if not comment or not policies.can_view_document(request.user, comment.document):
            return _error_response('not_found', 'Comment not found.', status.HTTP_404_NOT_FOUND)

        if not comment_service.delete_document_comment(comment, request.user):
            return _error_response('permission_denied', 'ທ່ານບໍ່ມີສິດລົບຄຳເຫັນນີ້', status.HTTP_403_FORBIDDEN)
        return Response({'success': True}, status=status.HTTP_200_OK)


class DocumentShareCreateAPIView(APIView):
    """Create an external share link when permitted by RBAC and confidentiality policy."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Documents'], summary='Create document share link', request=DocumentShareCreateSerializer, responses={201: OpenApiTypes.OBJECT})
    def post(self, request, pk):
        document = selectors.get_document_by_id(pk, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)
        if not policies.can_share_document(request.user, document):
            return _error_response('permission_denied', 'ທ່ານບໍ່ມີສິດແບ່ງປັນເອກະສານນີ້', status.HTTP_403_FORBIDDEN)

        serializer = DocumentShareCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        share = share_service.create_share_link(
            document=document,
            user=request.user,
            allow_download=serializer.validated_data['allowDownload'],
            expires_in_days=serializer.validated_data['expiresInDays'],
            request=request,
        )
        return Response(
            {
                'token': share.token,
                'sharePath': f'/s/{share.token}/',
                'allowDownload': share.allow_download,
                'expiresAt': share.expires_at,
            },
            status=status.HTTP_201_CREATED,
        )


class DocumentTrashListAPIView(APIView):
    """Return paginated soft-deleted documents visible to the authenticated user."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Documents'], summary='List soft-deleted trash documents', responses={200: DocumentSummarySerializer(many=True)})
    def get(self, request):
        trash_docs = selectors.get_trash_documents(request.user)
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(trash_docs, request, view=self)
        serializer = DocumentSummarySerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)


class DocumentRestoreAPIView(APIView):
    """Restore a soft-deleted document from the trash."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Documents'], summary='Restore document from trash', request=None, responses={200: DocumentDetailSerializer})
    def post(self, request, pk):
        document = selectors.get_document_by_id(pk, include_deleted=True, user=request.user)
        if not document or not document.is_deleted:
            return _error_response('not_found', 'Document not found in trash.', status.HTTP_404_NOT_FOUND)
        if not policies.can_edit_document(request.user, document):
            return _error_response('permission_denied', 'ທ່ານບໍ່ມີສິດກູ້ຄືນເອກະສານນີ້', status.HTTP_403_FORBIDDEN)

        document_service.restore_document(document, request.user, request)
        return Response(DocumentDetailSerializer(document, context={'request': request}).data, status=status.HTTP_200_OK)


class TemplateListAPIView(APIView):
    """Return paginated organization and department document templates."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Templates'], summary='List organization & department templates', responses={200: DocumentTemplateSerializer(many=True)})
    def get(self, request):
        category_id = request.query_params.get('category', '').strip()
        query = (request.query_params.get('search') or request.query_params.get('q') or '').strip()
        templates = selectors.get_templates_for_user(request.user, category_id=category_id, query=query)
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(templates, request, view=self)
        serializer = DocumentTemplateSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class TemplateDownloadAPIView(APIView):
    """Decrypt and download an organization or department document template."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Templates'], summary='Download document template file', responses={(200, 'application/octet-stream'): OpenApiTypes.BINARY})
    def get(self, request, pk):
        template = selectors.get_template_by_id(pk, user=request.user)
        if not template:
            return _error_response('not_found', 'Template not found.', status.HTTP_404_NOT_FOUND)

        content = document_service.serve_template_content(template, user=request.user, request=request)
        content_type, _ = mimetypes.guess_type(template.filename())
        safe_filename = sanitize_download_filename(template.filename(), default='template')
        response = HttpResponse(content, content_type=content_type or 'application/octet-stream')
        response['Content-Disposition'] = f'attachment; filename="{safe_filename}"'
        response['Cache-Control'] = 'private, no-store'
        return response


class AuditLogListAPIView(APIView):
    """Return paginated audit logs restricted to Admin, Manager, and CEO roles."""

    permission_classes = [IsAuthenticated, IsAdminOrManager]

    @extend_schema(tags=['Audit'], summary='List enterprise audit logs (Admin/Manager/CEO)', responses={200: AuditLogSerializer(many=True)})
    def get(self, request):
        action_filter = request.query_params.get('action', '').strip()
        user_filter = request.query_params.get('user', '').strip()
        document_filter = request.query_params.get('document', '').strip()
        search = (request.query_params.get('search') or request.query_params.get('q') or '').strip()

        logs = selectors.get_audit_logs(
            action_filter=action_filter,
            user_filter=user_filter,
            search=search,
        )
        if document_filter:
            logs = logs.filter(document_id=document_filter)

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(logs, request, view=self)
        serializer = AuditLogSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)
