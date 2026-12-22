import json
import time

from django.http import StreamingHttpResponse
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, OpenApiTypes, extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.renderers import BaseRenderer, JSONRenderer
from rest_framework.response import Response
from rest_framework.views import APIView

from api.pagination import StandardResultsSetPagination
from documents import selectors
from .serializers.notification_serializers import NotificationSerializer


class ServerSentEventRenderer(BaseRenderer):
    """Allow DRF content negotiation for Accept: text/event-stream SSE clients."""

    media_type = 'text/event-stream'
    format = 'event-stream'
    charset = 'utf-8'

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data


def _format_sse_event(event_name, payload, event_id=None):
    lines = []
    if event_id is not None:
        lines.append(f'id: {event_id}')
    lines.append(f'event: {event_name}')
    lines.append(f'data: {json.dumps(payload, default=str)}')
    return '\n'.join(lines) + '\n\n'


class NotificationListAPIView(APIView):
    """List paginated notifications and unread count for the authenticated user."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Notifications'],
        summary='List user notifications',
        parameters=[OpenApiParameter('unread', OpenApiTypes.STR, description='Pass "1" to filter unread notifications')],
        responses={200: NotificationSerializer(many=True)},
    )
    def get(self, request):
        unread_only = request.query_params.get('unread', '0') == '1'
        notifications = selectors.get_user_notifications(request.user, unread_only=unread_only)
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(notifications, request, view=self)
        serializer = NotificationSerializer(page, many=True)
        response = paginator.get_paginated_response(serializer.data)
        response.data['unreadCount'] = selectors.get_unread_notification_count(request.user)
        return response


class NotificationMarkReadAPIView(APIView):
    """Mark a single notification owned by the authenticated user as read."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Notifications'], summary='Mark notification as read', request=None, responses={200: OpenApiTypes.OBJECT})
    def post(self, request, pk):
        notification = selectors.get_user_notifications(request.user).filter(pk=pk).first()
        if not notification:
            return Response(
                {'error': {'code': 'not_found', 'message': 'Notification not found.', 'details': {}}},
                status=status.HTTP_404_NOT_FOUND,
            )

        if not notification.is_read:
            notification.is_read = True
            notification.read_at = timezone.now()
            notification.save(update_fields=['is_read', 'read_at'])

        return Response(
            {
                'notification': NotificationSerializer(notification).data,
                'unreadCount': selectors.get_unread_notification_count(request.user),
            },
            status=status.HTTP_200_OK,
        )


class NotificationMarkAllReadAPIView(APIView):
    """Mark all unread notifications for the authenticated user as read."""

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Notifications'], summary='Mark all notifications as read', request=None, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        updated = selectors.get_user_notifications(request.user, unread_only=True).update(
            is_read=True,
            read_at=timezone.now(),
        )
        return Response({'updated': updated, 'unreadCount': 0}, status=status.HTTP_200_OK)


class NotificationSSEStreamView(APIView):
    """Stream real-time notifications over Server-Sent Events (SSE) with Last-Event-ID replay."""

    permission_classes = [IsAuthenticated]
    renderer_classes = [ServerSentEventRenderer, JSONRenderer]

    @extend_schema(
        tags=['Notifications'],
        summary='Subscribe to SSE notification stream',
        parameters=[OpenApiParameter('lastEventId', OpenApiTypes.STR, description='Replay events after ID')],
        responses={(200, 'text/event-stream'): OpenApiTypes.STR},
    )
    def get(self, request):
        raw_last_id = request.headers.get('Last-Event-ID') or request.query_params.get('lastEventId') or '0'
        try:
            last_id = max(int(raw_last_id), 0)
        except ValueError:
            last_id = 0

        once = request.query_params.get('once') == '1'
        user = request.user

        def event_stream():
            nonlocal last_id
            yield 'retry: 3000\n\n'
            yield _format_sse_event(
                'connected',
                {'unreadCount': selectors.get_unread_notification_count(user)},
            )

            max_cycles = 1 if once else 24
            for cycle in range(max_cycles):
                new_items = list(selectors.get_notifications_since_id(user, last_id)[:50])
                for item in new_items:
                    payload = NotificationSerializer(item).data
                    last_id = item.pk
                    yield _format_sse_event('notification', payload, event_id=item.pk)

                if once or cycle == max_cycles - 1:
                    break
                if cycle % 6 == 5:
                    yield ': keepalive\n\n'
                time.sleep(2.5)

        response = StreamingHttpResponse(event_stream(), content_type='text/event-stream')
        response['Cache-Control'] = 'no-cache'
        response['X-Accel-Buffering'] = 'no'
        return response
