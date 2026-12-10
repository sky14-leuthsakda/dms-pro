import { apiClient } from './client';
import { SignatureRequest } from '../../types/document';

export const signaturesApi = {
  async getPendingSignatures(): Promise<SignatureRequest[]> {
    const response = await apiClient.get<SignatureRequest[]>('/signatures/pending/');
    return response.data;
  },

  async signDocument(signatureRequestId: number, signatureImageBase64: string): Promise<{ success: boolean }> {
    const response = await apiClient.post(`/signatures/${signatureRequestId}/sign/`, {
      signature: signatureImageBase64,
    });
    return response.data;
  },
};
