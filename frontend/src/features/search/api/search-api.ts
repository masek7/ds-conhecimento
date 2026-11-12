import { apiClient } from '@/lib/api-client';

export interface SearchResultItem {
  id: string;
  title: string;
  slug: string;
  description?: string;
  department_name: string;
  department_slug: string;
  category_name?: string;
  version_number: number;
  status: 'draft' | 'in_review' | 'published' | 'archived';
  snippet?: string;
}

export interface SearchResponse {
  results: SearchResultItem[];
  total: number;
}

export async function searchGlobalApi(query: string, deptSlug?: string): Promise<SearchResultItem[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (deptSlug) params.set('dept', deptSlug);

  const response = await apiClient.get<SearchResponse>(`/api/search?${params.toString()}`);
  return response.results ?? [];
}
