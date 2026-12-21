import mimetypes

from django.db.models import Count
from django.http import HttpResponse
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from api.pagination import StandardResultsSetPagination
from api.permissions import IsAdminOrManager
from documents import policies, selectors
from documents.forms import DocumentForm
from documents.models import Category, Tag
from documents.services import comment_service, document_service, share_service
from signatures.models import SignatureRequest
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


def _error_response(code, message, http_status, details=None):
    return Response(
        {'error': {'code': code, 'message': message, 'details': details or {}}},
        status=http_status,
    )


def _document_list_context(user, queryset):
    """Precompute favorite and pending-signature IDs in bulk to avoid N+1 queries."""
    doc_ids = list(queryset.values_list('id', flat=True))
    favorite_ids = selectors.get_user_favorite_ids(user)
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
        context = _document_list_context(request.user, documents)
        context['request'] = request
        serializer = DocumentSummarySerializer(page, many=True, context=context)
        return paginator.get_paginated_response(serializer.data)


class DocumentUploadAPIView(APIView):
    """Handle encrypted document upload with server-side validation and audit logging."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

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

    def get(self, request, pk):
        document = selectors.get_document_detail(pk, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)
        serializer = DocumentDetailSerializer(document, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)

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
        response['Content-Disposition'] = f'{disposition}; filename="{document.filename()}"'
        response['Cache-Control'] = 'private, no-store'
        return response


class DocumentCategoryListAPIView(APIView):
    """List categories with document counts scoped to the current user."""

    permission_classes = [IsAuthenticated]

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

    def post(self, request, pk):
        document = selectors.get_document_by_id(pk, user=request.user)
        if not document:
            return _error_response('not_found', 'Document not found.', status.HTTP_404_NOT_FOUND)

        favorited, total_favorites = document_service.toggle_document_favorite(document, request.user)
        return Response({'favorited': favorited, 'totalFavorites': total_favorites}, status=status.HTTP_200_OK)


class DocumentCommentCreateAPIView(APIView):
    """Add an internal comment to a permitted document and record an audit log entry."""

    permission_classes = [IsAuthenticated]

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

    def get(self, request):
        trash_docs = selectors.get_trash_documents(request.user)
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(trash_docs, request, view=self)
        serializer = DocumentSummarySerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)


class DocumentRestoreAPIView(APIView):
    """Restore a soft-deleted document from the trash."""

    permission_classes = [IsAuthenticated]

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

    def get(self, request, pk):
        template = selectors.get_template_by_id(pk, user=request.user)
        if not template:
            return _error_response('not_found', 'Template not found.', status.HTTP_404_NOT_FOUND)

        content = document_service.serve_template_content(template, user=request.user, request=request)
        content_type, _ = mimetypes.guess_type(template.filename())
        response = HttpResponse(content, content_type=content_type or 'application/octet-stream')
        response['Content-Disposition'] = f'attachment; filename="{template.filename()}"'
        response['Cache-Control'] = 'private, no-store'
        return response


class AuditLogListAPIView(APIView):
    """Return paginated audit logs restricted to Admin, Manager, and CEO roles."""

    permission_classes = [IsAuthenticated, IsAdminOrManager]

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
