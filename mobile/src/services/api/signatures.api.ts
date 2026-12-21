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

  async getStamps(page?: number): Promise<PaginatedResponse<OrganizationStamp>> {
    const response = await apiClient.get<PaginatedResponse<OrganizationStamp>>(
      '/signatures/stamps/',
      { params: { active: '1', ...(page ? { page } : {}) } }
    );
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
};
