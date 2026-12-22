import { apiClient } from './client';
import type { AuditLogItem, PaginatedResponse } from '../../types/document';

export interface AuditLogQueryParams {
  action?: string;
  user?: string;
  document?: number | string;
  search?: string;
  page?: number;
}

export const auditApi = {
  async getAuditLogs(params?: AuditLogQueryParams): Promise<PaginatedResponse<AuditLogItem>> {
    const cleanParams: Record<string, string | number> = {};
    if (params?.action) cleanParams.action = params.action;
    if (params?.user) cleanParams.user = params.user;
    if (params?.document !== undefined && params.document !== '') {
      cleanParams.document = params.document;
    }
    if (params?.search) cleanParams.search = params.search;
    if (params?.page) cleanParams.page = params.page;

    const response = await apiClient.get<PaginatedResponse<AuditLogItem>>('/audit-logs/', {
      params: cleanParams,
    });
    return response.data;
  },
};
