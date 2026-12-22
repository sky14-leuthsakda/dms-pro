import type { User } from './auth';

export type DocumentStatus = 'draft' | 'review' | 'approved' | 'archived';

export type ConfidentialityLevel = 'public' | 'internal' | 'confidential' | 'restricted';

export type DocumentSpace = '' | 'personal' | 'department' | 'public';

export type SignatureRequestStatus = 'pending' | 'signed' | 'declined';

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface DocumentAuthor {
  id: number;
  username: string;
  fullName?: string;
}

export interface DocumentCategory {
  id: number;
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  docCount?: number;
}

export interface DocumentTag {
  id: number;
  name: string;
  color?: string;
  docCount?: number;
}

export interface DocumentDepartment {
  id: number;
  name: string;
  code: string;
}

export interface DocumentVersion {
  id: number;
  versionNumber: number;
  fileName: string;
  fileSize: string;
  note?: string;
  editedBy?: DocumentAuthor | null;
  createdAt: string;
}

export interface DocumentComment {
  id: number;
  user: DocumentAuthor;
  comment: string;
  createdAt: string;
}

export interface DocumentItem {
  id: number;
  title: string;
  description?: string;
  fileName: string;
  fileSize: string;
  fileSizeBytes?: number;
  fileExtension: string;
  isPreviewable?: boolean;
  status: DocumentStatus;
  statusDisplay?: string;
  confidentiality?: ConfidentialityLevel;
  confidentialityDisplay?: string;
  category?: DocumentCategory | null;
  department?: DocumentDepartment | null;
  tags?: DocumentTag[];
  author: DocumentAuthor;
  isFavorite?: boolean;
  requiresSignature?: boolean;
  viewCount?: number;
  downloadCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentItem {
  versions: DocumentVersion[];
  comments: DocumentComment[];
  canEdit: boolean;
  canDelete: boolean;
  canShare: boolean;
}

export interface SignatureRequest {
  id: number;
  document: DocumentItem;
  requester: DocumentAuthor;
  assignedTo: DocumentAuthor;
  status: SignatureRequestStatus;
  statusDisplay?: string;
  message?: string;
  createdAt: string;
  completedAt?: string | null;
}

export interface SignerOption {
  id: number;
  username: string;
  fullName: string;
  role: string;
  department?: string | null;
}

export interface PersonalSignature {
  id: number;
  name: string;
  title?: string;
  isDefault: boolean;
  imageUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationStamp {
  id: number;
  name: string;
  stampType: 'department' | 'company';
  stampTypeDisplay?: string;
  department?: number | null;
  departmentName?: string | null;
  isActive: boolean;
  imageUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavedSignature {
  signatureDataUrl: string;
  title: string;
  updatedAt: string;
}

export interface DocumentSignatureResult {
  id: number;
  certificateId: string;
  documentId: number;
  documentTitle: string;
  signer: DocumentAuthor;
  signerTitle?: string;
  signatureType: string;
  personalSignatureId?: number | null;
  stampId?: number | null;
  stampName?: string | null;
  stampType?: string | null;
  documentHash: string;
  isDocumentIntact: boolean;
  notes?: string;
  signedAt: string;
}

export interface DocumentTemplate {
  id: number;
  title: string;
  description?: string;
  fileName: string;
  fileExtension: string;
  fileSize: string;
  fileSizeBytes?: number;
  category?: DocumentCategory | null;
  department?: DocumentDepartment | null;
  updatedAt: string;
}

export interface NotificationItem {
  id: number;
  type: string;
  typeDisplay?: string;
  title: string;
  message: string;
  actor?: DocumentAuthor | null;
  documentId?: number | null;
  documentTitle?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface PaginatedNotifications extends PaginatedResponse<NotificationItem> {
  unreadCount: number;
}

export interface DashboardCounts {
  accessibleDocuments: number;
  personalDocuments: number;
  departmentDocuments: number;
  publicDocuments: number;
  pendingSignatures: number;
  sentSignatureRequests: number;
  unreadNotifications: number;
  templatesCount: number;
}

export interface DashboardSummary {
  user: User;
  counts: DashboardCounts;
  recentDocuments: DocumentItem[];
  pendingSignatureRequests: SignatureRequest[];
  recentNotifications: NotificationItem[];
}

export type AuditLogAction =
  | 'upload'
  | 'edit'
  | 'delete'
  | 'restore'
  | 'perm_delete'
  | 'download'
  | 'preview'
  | 'share'
  | 'comment'
  | 'sign'
  | 'decline'
  | 'login'
  | 'logout'
  | string;

export interface AuditLogItem {
  id: number;
  user: DocumentAuthor | null;
  action: AuditLogAction;
  actionDisplay?: string;
  documentId?: number | null;
  documentTitle?: string | null;
  description: string;
  ipAddress?: string | null;
  createdAt: string;
}

export interface UpdateDocumentPayload {
  title?: string;
  description?: string;
  category?: number | string | null;
  status?: DocumentStatus;
  confidentiality?: ConfidentialityLevel;
  tags?: number[];
  versionNote?: string;
}

export interface DocumentSharePayload {
  allowDownload: boolean;
  expiresInDays?: number | null;
}

export interface DocumentShareResponse {
  token: string;
  sharePath: string;
  allowDownload: boolean;
  expiresAt: string | null;
}
