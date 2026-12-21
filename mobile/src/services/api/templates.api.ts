import { apiClient } from './client';
import type { DocumentTemplate, PaginatedResponse } from '../../types/document';

export interface TemplateQueryParams {
  search?: string;
  category?: number | string;
  page?: number;
}

export const templatesApi = {
  async getTemplates(params?: TemplateQueryParams): Promise<PaginatedResponse<DocumentTemplate>> {
    const cleanParams: Record<string, string | number> = {};
    if (params?.search) cleanParams.search = params.search;
    if (params?.category) cleanParams.category = params.category;
    if (params?.page) cleanParams.page = params.page;

    const response = await apiClient.get<PaginatedResponse<DocumentTemplate>>('/templates/', {
      params: cleanParams,
    });
    return response.data;
  },

  async downloadTemplateBlob(id: number): Promise<Blob> {
    const response = await apiClient.get<Blob>(`/templates/${id}/download/`, {
      responseType: 'blob',
    });
    return response.data;
  },
};
