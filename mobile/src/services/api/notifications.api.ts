import { apiClient } from './client';
import type { NotificationItem, PaginatedNotifications } from '../../types/document';

export const notificationsApi = {
  async getNotifications(params?: { unread?: boolean; page?: number }): Promise<PaginatedNotifications> {
    const query: Record<string, string | number> = {};
    if (params?.unread) query.unread = '1';
    if (params?.page) query.page = params.page;

    const response = await apiClient.get<PaginatedNotifications>('/notifications/', {
      params: query,
    });
    return response.data;
  },

  async markRead(id: number): Promise<{ notification: NotificationItem; unreadCount: number }> {
    const response = await apiClient.post<{ notification: NotificationItem; unreadCount: number }>(
      `/notifications/${id}/read/`
    );
    return response.data;
  },

  async markAllRead(): Promise<{ updated: number; unreadCount: number }> {
    const response = await apiClient.post<{ updated: number; unreadCount: number }>(
      '/notifications/read-all/'
    );
    return response.data;
  },
};
