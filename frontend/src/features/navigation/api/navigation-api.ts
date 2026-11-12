import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export interface NavTreeDocumentItem {
  id: string;
  title: string;
  slug: string;
  status: 'draft' | 'in_review' | 'published' | 'archived';
  version: string;
  department_slug: string;
}

export interface NavTreeCategoryItem {
  id: string;
  name: string;
  slug: string;
  is_global: boolean;
  document_count: number;
  documents: NavTreeDocumentItem[];
}

export interface NavTreeDepartmentItem {
  id: string;
  name: string;
  slug: string;
  document_count: number;
  categories: NavTreeCategoryItem[];
}

export async function fetchNavigationTreeApi(): Promise<NavTreeDepartmentItem[]> {
  return apiClient.get<NavTreeDepartmentItem[]>('/api/navigation/tree');
}

export function useNavigationTreeQuery() {
  return useQuery({
    queryKey: ['navigation', 'tree'],
    queryFn: fetchNavigationTreeApi,
    staleTime: 1000 * 60, // 1 minuto
  });
}
