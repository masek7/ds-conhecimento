import { apiClient } from '@/lib/api-client';

export interface DocxUploadResponse {
  temp_file_id: string;
  original_filename: string;
  extracted_title: string;
  suggested_slug: string;
  markdown_preview: string;
  media_count: number;
}

export interface DocxConfirmPayload {
  temp_file_id: string;
  department_id: string;
  category_id?: string | null;
  target_slug: string;
  target_title: string;
}

export async function uploadDocxApi(file: File): Promise<DocxUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);

  return apiClient.post<DocxUploadResponse>('/api/imports/docx-upload', formData);
}

export async function confirmDocxApi(payload: DocxConfirmPayload): Promise<{
  id: string;
  slug: string;
  department_slug: string;
}> {
  return apiClient.post<{ id: string; slug: string; department_slug: string }>(
    '/api/imports/docx-confirm',
    payload
  );
}
