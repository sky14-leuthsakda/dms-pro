import { apiClient } from './client';
import type {
  DocumentSignatureResult,
  OrganizationStamp,
  PaginatedResponse,
  PersonalSignature,
  SavedSignature,
  SignatureRequest,
  SignerOption,
} from '../../types/document';

export interface SignDocumentPayload {
  signature?: string;
  useSaved?: boolean;
  personalSignatureId?: number;
  stampId?: number;
  signerTitle?: string;
  signatureType?: 'draw' | 'upload' | 'saved' | 'personal';
  notes?: string;
}

export interface StampQueryParams {
  stamp_type?: 'department' | 'company';
  department?: number | string;
  active?: '1' | '0';
  page?: number;
}

export interface CreatePersonalSignaturePayload {
  name: string;
  title?: string;
  isDefault?: boolean;
  signatureDataUrl: string;
}

export interface UpdatePersonalSignaturePayload {
  name?: string;
  title?: string;
  isDefault?: boolean;
  signatureDataUrl?: string;
}

export interface UpdateStampPayload {
  name?: string;
  stampType?: 'department' | 'company';
  department?: number | null;
  isActive?: boolean;
}

export interface StampPreviewResponse {
  previewDataUrl: string;
  width: number;
  height: number;
}

export const signaturesApi = {
  async getPendingSignatures(page?: number): Promise<PaginatedResponse<SignatureRequest>> {
    const response = await apiClient.get<PaginatedResponse<SignatureRequest>>('/signatures/pending/', {
      params: page ? { page } : undefined,
    });
    return response.data;
  },

  async getSentSignatures(page?: number): Promise<PaginatedResponse<SignatureRequest>> {
    const response = await apiClient.get<PaginatedResponse<SignatureRequest>>('/signatures/sent/', {
      params: page ? { page } : undefined,
    });
    return response.data;
  },

  async getSigners(): Promise<SignerOption[]> {
    const response = await apiClient.get<SignerOption[]>('/signatures/signers/');
    return response.data;
  },

  async createSignatureRequest(
    documentId: number,
    assignedTo: number,
    message = ''
  ): Promise<SignatureRequest> {
    const response = await apiClient.post<SignatureRequest>(
      `/documents/${documentId}/signature-requests/`,
      { assignedTo, message }
    );
    return response.data;
  },

  async signDocument(
    signatureRequestId: number,
    payload: SignDocumentPayload
  ): Promise<{ success: boolean; signature: DocumentSignatureResult }> {
    const response = await apiClient.post<{ success: boolean; signature: DocumentSignatureResult }>(
      `/signatures/${signatureRequestId}/sign/`,
      payload
    );
    return response.data;
  },

  async declineSignature(signatureRequestId: number, reason = ''): Promise<{ success: boolean }> {
    const response = await apiClient.post<{ success: boolean }>(
      `/signatures/${signatureRequestId}/decline/`,
      { reason }
    );
    return response.data;
  },

  async getPersonalSignatures(page?: number): Promise<PaginatedResponse<PersonalSignature>> {
    const response = await apiClient.get<PaginatedResponse<PersonalSignature>>(
      '/signatures/personal/',
      { params: page ? { page } : undefined }
    );
    return response.data;
  },

  async createPersonalSignature(
    payload: FormData | CreatePersonalSignaturePayload
  ): Promise<PersonalSignature> {
    const response = await apiClient.post<PersonalSignature>('/signatures/personal/', payload);
    return response.data;
  },

  async updatePersonalSignature(
    id: number,
    payload: FormData | UpdatePersonalSignaturePayload
  ): Promise<PersonalSignature> {
    const response = await apiClient.patch<PersonalSignature>(
      `/signatures/personal/${id}/`,
      payload
    );
    return response.data;
  },

  async deletePersonalSignature(id: number): Promise<{ success: boolean }> {
    const response = await apiClient.delete<{ success: boolean }>(`/signatures/personal/${id}/`);
    return response.data;
  },

  async getStamps(page?: number): Promise<PaginatedResponse<OrganizationStamp>> {
    const response = await apiClient.get<PaginatedResponse<OrganizationStamp>>(
      '/signatures/stamps/',
      { params: { active: '1', ...(page ? { page } : {}) } }
    );
    return response.data;
  },

  async getAllStamps(
    params?: StampQueryParams
  ): Promise<PaginatedResponse<OrganizationStamp>> {
    const cleanParams: Record<string, string | number> = {};
    if (params?.stamp_type) cleanParams.stamp_type = params.stamp_type;
    if (params?.department !== undefined && params.department !== '') {
      cleanParams.department = params.department;
    }
    if (params?.active) cleanParams.active = params.active;
    if (params?.page) cleanParams.page = params.page;

    const response = await apiClient.get<PaginatedResponse<OrganizationStamp>>(
      '/signatures/stamps/',
      { params: cleanParams }
    );
    return response.data;
  },

  async previewStampImage(formData: FormData): Promise<StampPreviewResponse> {
    const response = await apiClient.post<StampPreviewResponse>(
      '/signatures/stamps/preview/',
      formData
    );
    return response.data;
  },

  async createStamp(formData: FormData): Promise<OrganizationStamp> {
    const response = await apiClient.post<OrganizationStamp>('/signatures/stamps/', formData);
    return response.data;
  },

  async updateStamp(
    id: number,
    payload: FormData | UpdateStampPayload
  ): Promise<OrganizationStamp> {
    const response = await apiClient.patch<OrganizationStamp>(`/signatures/stamps/${id}/`, payload);
    return response.data;
  },

  async deleteStamp(id: number): Promise<{ success: boolean }> {
    const response = await apiClient.delete<{ success: boolean }>(`/signatures/stamps/${id}/`);
    return response.data;
  },

  async getSavedSignature(): Promise<SavedSignature | null> {
    const response = await apiClient.get<SavedSignature | { signatureDataUrl: string | null }>(
      '/signatures/saved/'
    );
    if (!response.data || !response.data.signatureDataUrl) {
      return null;
    }
    return response.data as SavedSignature;
  },

  async saveLegacySignature(signatureDataUrl: string, title = ''): Promise<SavedSignature> {
    const response = await apiClient.put<SavedSignature>('/signatures/saved/', {
      signatureDataUrl,
      title,
    });
    return response.data;
  },

  async verifyCertificate(certificateId: string): Promise<DocumentSignatureResult> {
    const response = await apiClient.get<DocumentSignatureResult>(
      `/signatures/certificates/${certificateId}/`
    );
    return response.data;
  },

  async downloadCertificatePdfBlob(certificateId: string, download = true): Promise<Blob> {
    const response = await apiClient.get<Blob>(
      `/signatures/certificates/${certificateId}/pdf/`,
      {
        params: { download: download ? '1' : '0' },
        responseType: 'blob',
      }
    );
    return response.data;
  },
};
