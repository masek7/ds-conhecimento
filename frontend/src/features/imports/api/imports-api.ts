import { apiClient } from '@/lib/api-client';

export interface ExtractedDocxImage {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
}

export interface DocxUploadResponse {
  file_token: string;
  original_filename: string;
  sha256: string;
  size_bytes: number;
  markdown: string;
  warnings: string[];
  suggested_title: string;
  suggested_slug: string;
  extracted_images: ExtractedDocxImage[];
}

export interface DocxConfirmPayload {
  file_token: string;
  title: string;
  slug: string;
  department_id: string;
  category_id?: string | null;
  content_markdown: string;
  change_summary?: string;
  tags?: string[];
}

export interface DocxConfirmResponse {
  message: string;
  document_id: string;
  title: string;
  slug: string;
  department_slug: string;
}

export interface DocxBatchItemResult {
  filename: string;
  status: 'imported' | 'error';
  document_id?: string;
  title?: string;
  slug?: string;
  department_slug?: string;
  warnings?: string[];
  error?: string;
}

export interface DocxBatchResponse {
  message: string;
  department_slug: string;
  imported_count: number;
  failed_count: number;
  items: DocxBatchItemResult[];
}

export async function uploadDocxApi(file: File): Promise<DocxUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);

  return apiClient.post<DocxUploadResponse>('/api/imports/docx-upload', formData);
}

export async function confirmDocxApi(
  payload: DocxConfirmPayload
): Promise<DocxConfirmResponse> {
  return apiClient.post<DocxConfirmResponse>('/api/imports/docx-confirm', payload);
}

export async function uploadDocxBatchApi(params: {
  files: File[];
  departmentId: string;
  categoryId?: string | null;
}): Promise<DocxBatchResponse> {
  const formData = new FormData();
  formData.append('department_id', params.departmentId);
  if (params.categoryId) {
    formData.append('category_id', params.categoryId);
  }
  for (const file of params.files) {
    formData.append('files', file);
  }

  return apiClient.post<DocxBatchResponse>('/api/imports/docx-batch', formData);
}
