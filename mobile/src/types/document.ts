export interface DocumentCategory {
  id: number;
  name: string;
  slug: string;
}

export interface DocumentItem {
  id: number;
  title: string;
  documentNumber: string;
  fileSize: string;
  fileExtension: string;
  createdAt: string;
  updatedAt: string;
  status: 'draft' | 'published' | 'archived';
  category?: DocumentCategory;
  author: {
    id: number;
    username: string;
    fullName?: string;
  };
  requiresSignature?: boolean;
}

export interface SignatureRequest {
  id: number;
  document: DocumentItem;
  status: 'pending' | 'signed' | 'rejected';
  requestedAt: string;
  deadline?: string;
}
