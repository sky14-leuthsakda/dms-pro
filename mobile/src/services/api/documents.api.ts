import { apiClient } from './client';
import type {
  DocumentCategory,
  DocumentComment,
  DocumentDetail,
  DocumentItem,
  DocumentSharePayload,
  DocumentShareResponse,
  DocumentSpace,
  DocumentTag,
  PaginatedResponse,
  UpdateDocumentPayload,
} from '../../types/document';

export interface DocumentQueryParams {
  search?: string;
  category?: number | string;
  status?: string;
  confidentiality?: string;
  tag?: number | string;
  file_type?: string;
  tab?: string;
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
    if (params?.tag) cleanParams.tag = params.tag;
    if (params?.file_type) cleanParams.file_type = params.file_type;
    if (params?.tab) cleanParams.tab = params.tab;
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

  async updateDocument(
    id: number,
    payload: FormData | UpdateDocumentPayload
  ): Promise<DocumentDetail> {
    const response = await apiClient.patch<DocumentDetail>(`/documents/${id}/`, payload);
    return response.data;
  },

  async deleteDocument(id: number): Promise<{ success: boolean }> {
    const response = await apiClient.delete<{ success: boolean }>(`/documents/${id}/`);
    return response.data;
  },

  async getCategories(): Promise<DocumentCategory[]> {
    const response = await apiClient.get<DocumentCategory[]>('/documents/categories/');
    return response.data;
  },

  async getTags(): Promise<DocumentTag[]> {
    const response = await apiClient.get<DocumentTag[]>('/documents/tags/');
    return response.data;
  },

  async uploadDocument(formData: FormData): Promise<DocumentDetail> {
    const response = await apiClient.post<DocumentDetail>('/documents/upload/', formData);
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

  async deleteComment(commentId: number): Promise<{ success: boolean }> {
    const response = await apiClient.delete<{ success: boolean }>(
      `/documents/comments/${commentId}/`
    );
    return response.data;
  },

  async createShareLink(
    id: number,
    payload: DocumentSharePayload
  ): Promise<DocumentShareResponse> {
    const response = await apiClient.post<DocumentShareResponse>(`/documents/${id}/share/`, payload);
    return response.data;
  },

  async getTrashDocuments(page?: number): Promise<PaginatedResponse<DocumentItem>> {
    const response = await apiClient.get<PaginatedResponse<DocumentItem>>('/documents/trash/', {
      params: page ? { page } : undefined,
    });
    return response.data;
  },

  async restoreDocument(id: number): Promise<DocumentDetail> {
    const response = await apiClient.post<DocumentDetail>(`/documents/${id}/restore/`);
    return response.data;
  },

  async downloadFileBlob(id: number, download = false): Promise<Blob> {
    const response = await apiClient.get<Blob>(`/documents/${id}/file/`, {
      params: { download: download ? '1' : '0' },
      responseType: 'blob',
    });
    return response.data;
  },

  async downloadVersionFileBlob(
    documentId: number,
    versionId: number,
    download = false
  ): Promise<Blob> {
    const response = await apiClient.get<Blob>(
      `/documents/${documentId}/versions/${versionId}/file/`,
      {
        params: { download: download ? '1' : '0' },
        responseType: 'blob',
      }
    );
    return response.data;
  },
};
