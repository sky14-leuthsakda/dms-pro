import { apiClient } from './client';
import { DocumentItem, DocumentCategory } from '../../types/document';

export interface DocumentQueryParams {
  search?: string;
  category?: string;
  page?: number;
}

export interface PaginatedDocuments {
  count: number;
  results: DocumentItem[];
  next: string | null;
  previous: string | null;
}

export const documentsApi = {
  async getDocuments(params?: DocumentQueryParams): Promise<PaginatedDocuments> {
    const response = await apiClient.get<PaginatedDocuments>('/documents/', { params });
    return response.data;
  },

  async getDocumentDetail(id: number): Promise<DocumentItem> {
    const response = await apiClient.get<DocumentItem>(`/documents/${id}/`);
    return response.data;
  },

  async getCategories(): Promise<DocumentCategory[]> {
    const response = await apiClient.get<DocumentCategory[]>('/documents/categories/');
    return response.data;
  },

  async uploadDocument(formData: FormData): Promise<DocumentItem> {
    const response = await apiClient.post<DocumentItem>('/documents/upload/', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },
};
