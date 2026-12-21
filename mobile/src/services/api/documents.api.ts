import { apiClient } from './client';
import type {
  DocumentCategory,
  DocumentComment,
  DocumentDetail,
  DocumentItem,
  DocumentSpace,
  PaginatedResponse,
} from '../../types/document';

export interface DocumentQueryParams {
  search?: string;
  category?: number | string;
  status?: string;
  confidentiality?: string;
  space?: DocumentSpace;
  sort?: string;
  page?: number;
  page_size?: number;
}

export const documentsApi = {
  async getDocuments(params?: DocumentQueryParams): Promise<PaginatedResponse<DocumentItem>> {
    const cleanParams: Record<string, string | number> = {};
    if (params?.search) cleanParams.search = params.search;
    if (params?.category) cleanParams.category = params.category;
    if (params?.status) cleanParams.status = params.status;
    if (params?.confidentiality) cleanParams.confidentiality = params.confidentiality;
    if (params?.space) cleanParams.space = params.space;
    if (params?.sort) cleanParams.sort = params.sort;
    if (params?.page) cleanParams.page = params.page;
    if (params?.page_size) cleanParams.page_size = params.page_size;

    const response = await apiClient.get<PaginatedResponse<DocumentItem>>('/documents/', {
      params: cleanParams,
    });
    return response.data;
  },

  async getDocumentDetail(id: number): Promise<DocumentDetail> {
    const response = await apiClient.get<DocumentDetail>(`/documents/${id}/`);
    return response.data;
  },

  async getCategories(): Promise<DocumentCategory[]> {
    const response = await apiClient.get<DocumentCategory[]>('/documents/categories/');
    return response.data;
  },

  async uploadDocument(formData: FormData): Promise<DocumentDetail> {
    const response = await apiClient.post<DocumentDetail>('/documents/upload/', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  async toggleFavorite(id: number): Promise<{ favorited: boolean; totalFavorites: number }> {
    const response = await apiClient.post<{ favorited: boolean; totalFavorites: number }>(
      `/documents/${id}/favorite/`
    );
    return response.data;
  },

  async addComment(id: number, comment: string): Promise<DocumentComment> {
    const response = await apiClient.post<DocumentComment>(`/documents/${id}/comments/`, {
      comment,
    });
    return response.data;
  },

  async downloadFileBlob(id: number, download = false): Promise<Blob> {
    const response = await apiClient.get<Blob>(`/documents/${id}/file/`, {
      params: { download: download ? '1' : '0' },
      responseType: 'blob',
    });
    return response.data;
  },
};
