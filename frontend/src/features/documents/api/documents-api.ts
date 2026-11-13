import { useQuery } from '@tanstack/react-query';
import { apiClient, ApiError } from '@/lib/api-client';

export type DocumentStatus = 'draft' | 'in_review' | 'published' | 'archived';

export interface CatalogDocument {
  id: string;
  title: string;
  slug: string;
  description?: string;
  status: DocumentStatus;
  department_name: string;
  department_slug: string;
  category_name: string;
  published_version_number?: number | null;
  latest_version_number: number;
  updated_at: string;
  tags: string[];
  can_edit: boolean;
  can_publish: boolean;
  can_delete?: boolean;
}

export interface DocumentVersionSummary {
  id: string;
  version_number: number;
  change_summary?: string;
  created_by: string;
  created_at: string;
  is_published: boolean;
}

export interface CommentAnchorData {
  quote: string;
  prefix?: string;
  suffix?: string;
  version_number?: number;
}

export interface DocumentComment {
  id: string;
  body: string;
  author: string;
  is_resolved: boolean;
  version_id?: string | null;
  version_number?: number | null;
  anchor_data?: CommentAnchorData | string | null;
  is_anchor_outdated?: boolean;
  created_at: string;
}

export interface UploadedMediaResponse {
  id: string;
  url: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  is_image: boolean;
}

export interface DocumentDetails {
  id: string;
  title: string;
  slug: string;
  description?: string;
  status: DocumentStatus;
  department: {
    id: string;
    name: string;
    slug: string;
  };
  category: {
    id: string | null;
    name: string;
    slug: string;
  };
  owner: string;
  current_version: {
    id: string | null;
    version_number: number;
    title_snapshot: string;
    content_markdown: string;
    change_summary?: string;
    created_at: string;
    is_published: boolean;
  };
  versions: DocumentVersionSummary[];
  comments: DocumentComment[];
  tags: string[];
  can_edit: boolean;
  can_publish: boolean;
  can_delete?: boolean;
}

export interface VersionSnapshot {
  id: string;
  version_number: number;
  content_markdown: string;
  title_snapshot: string;
  change_summary?: string;
  created_by: string;
  created_at: string;
}

export interface CreateDocumentPayload {
  title: string;
  slug: string;
  department_id: string;
  category_id?: string | null;
  description?: string;
  tags?: string[];
  content_markdown?: string;
}

export interface SaveDraftPayload {
  title?: string;
  content_markdown: string;
  change_summary?: string;
  expected_version?: number;
}

export interface TransitionPayload {
  target_status: DocumentStatus;
}

export async function fetchDocumentsApi(
  params?: {
    dept?: string;
    cat?: string;
    status?: string;
    search?: string;
  },
  signal?: AbortSignal
): Promise<CatalogDocument[]> {
  const searchParams = new URLSearchParams();
  if (params?.dept) searchParams.set('dept', params.dept);
  if (params?.cat) searchParams.set('cat', params.cat);
  if (params?.status && params.status !== 'all') searchParams.set('status', params.status);
  if (params?.search?.trim()) searchParams.set('search', params.search.trim());

  const qs = searchParams.toString();
  return apiClient.get<CatalogDocument[]>(qs ? `/api/documents?${qs}` : '/api/documents', { signal });
}

export async function fetchDocumentDetailsApi(
  deptSlug: string,
  docSlug: string,
  signal?: AbortSignal
): Promise<DocumentDetails> {
  return apiClient.get<DocumentDetails>(`/api/documents/${deptSlug}/${docSlug}`, { signal });
}

export async function fetchDocumentLookupApi(
  identifier: string,
  signal?: AbortSignal
): Promise<DocumentDetails> {
  return apiClient.get<DocumentDetails>(`/api/documents/lookup/${identifier}`, { signal });
}

export async function fetchHistoricalVersionApi(
  docId: string,
  versionNumber: number,
  signal?: AbortSignal
): Promise<VersionSnapshot> {
  return apiClient.get<VersionSnapshot>(`/api/documents/${docId}/version/${versionNumber}`, { signal });
}

export async function exportDocumentPdfApi(deptSlug: string, docSlug: string): Promise<Blob> {
  return apiClient.downloadBlob(`/api/documents/${deptSlug}/${docSlug}/export/pdf`);
}

export async function createDocumentApi(payload: CreateDocumentPayload): Promise<{
  id: string;
  slug: string;
  dept_slug: string;
}> {
  return apiClient.post<{ id: string; slug: string; dept_slug: string }>('/api/documents', payload);
}

export async function saveDocumentDraftApi(
  docId: string,
  payload: SaveDraftPayload
): Promise<{
  message: string;
  version_number: number;
  status: DocumentStatus;
}> {
  return apiClient.put<{
    message: string;
    version_number: number;
    status: DocumentStatus;
  }>(`/api/documents/${docId}/save-draft`, payload);
}

export async function transitionDocumentApi(
  docId: string,
  payload: TransitionPayload
): Promise<{
  message: string;
  status: DocumentStatus;
}> {
  return apiClient.post<{
    message: string;
    status: DocumentStatus;
  }>(`/api/documents/${docId}/transition`, payload);
}

export async function addDocumentCommentApi(
  docId: string,
  body: string,
  anchorData?: CommentAnchorData | string,
  versionId?: string
): Promise<DocumentComment> {
  return apiClient.post<DocumentComment>(`/api/documents/${docId}/comments`, {
    body,
    anchor_data: anchorData ?? null,
    version_id: versionId ?? null,
  });
}

export async function uploadDocumentMediaApi(
  docId: string,
  file: File
): Promise<UploadedMediaResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`/api/documents/${docId}/media`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: formData,
  });

  if (!response.ok) {
    let detail = `Erro HTTP ${response.status}`;
    try {
      const json = await response.json();
      if (typeof json?.detail === 'string') {
        detail = json.detail;
      }
    } catch {
      // ignora erro de parse
    }
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as UploadedMediaResponse;
}

export async function resolveDocumentCommentApi(
  _docId: string,
  commentId: string
): Promise<{ message: string; is_resolved?: boolean }> {
  return apiClient.post<{ message: string; is_resolved?: boolean }>(
    `/api/comments/${commentId}/resolve`
  );
}

export interface DocumentLockHolder {
  user_id: string;
  display_name: string;
  email: string;
}

export interface DocumentLockStatus {
  document_id: string;
  locked: boolean;
  held_by_me: boolean;
  locked_by: DocumentLockHolder | null;
  locked_at: string | null;
  expires_at: string | null;
  queue_count: number;
  in_queue: boolean;
  queue_position: number | null;
  can_acquire: boolean;
  message: string;
}

export async function acquireDocumentLockApi(docId: string): Promise<DocumentLockStatus> {
  return apiClient.post<DocumentLockStatus>(`/api/documents/${docId}/lock`);
}

export async function heartbeatDocumentLockApi(docId: string): Promise<DocumentLockStatus> {
  return apiClient.post<DocumentLockStatus>(`/api/documents/${docId}/lock/heartbeat`);
}

export async function releaseDocumentLockApi(docId: string): Promise<{ released: boolean; document_id: string }> {
  return apiClient.delete<{ released: boolean; document_id: string }>(`/api/documents/${docId}/lock`);
}

export function releaseDocumentLockKeepalive(docId: string): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  void fetch(`/api/documents/${docId}/lock`, {
    method: 'DELETE',
    credentials: 'same-origin',
    keepalive: true,
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  }).catch(() => {});
}

export async function joinDocumentEditQueueApi(docId: string): Promise<DocumentLockStatus> {
  return apiClient.post<DocumentLockStatus>(`/api/documents/${docId}/lock/queue`);
}

export async function leaveDocumentEditQueueApi(docId: string): Promise<DocumentLockStatus> {
  return apiClient.delete<DocumentLockStatus>(`/api/documents/${docId}/lock/queue`);
}

export async function getDocumentLockStatusApi(docId: string): Promise<DocumentLockStatus> {
  return apiClient.get<DocumentLockStatus>(`/api/documents/${docId}/lock/status`);
}

export async function registerDocumentPresenceApi(
  docId: string
): Promise<{ active: boolean; document_id: string }> {
  return apiClient.post<{ active: boolean; document_id: string }>(
    `/api/documents/${docId}/presence`
  );
}

export function removeDocumentPresenceKeepalive(docId: string): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  void fetch(`/api/documents/${docId}/presence`, {
    method: 'DELETE',
    credentials: 'same-origin',
    keepalive: true,
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  }).catch(() => {});
}

export async function batchDeleteDocumentsApi(documentIds: string[]): Promise<{
  deleted_count: number;
  deleted_ids: string[];
  message: string;
}> {
  return apiClient.post<{
    deleted_count: number;
    deleted_ids: string[];
    message: string;
  }>('/api/documents/batch-delete', { document_ids: documentIds });
}

export function useDocumentsQuery(params?: {
  dept?: string;
  cat?: string;
  status?: string;
  search?: string;
  userId?: string | number;
}) {
  return useQuery({
    queryKey: [
      'documents',
      params?.userId ?? 'anonymous',
      params?.dept ?? '',
      params?.cat ?? '',
      params?.status ?? 'all',
      params?.search ?? '',
    ],
    queryFn: ({ signal }) => fetchDocumentsApi(params, signal),
    staleTime: 1000 * 30,
  });
}
