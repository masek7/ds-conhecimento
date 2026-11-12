import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export interface DepartmentItem {
  id: string;
  name: string;
  slug: string;
  description?: string;
  is_active: boolean;
  document_count?: number;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  department_id?: string | null;
  department_name?: string | null;
  document_count?: number;
}

export async function fetchDepartmentsApi(): Promise<DepartmentItem[]> {
  return apiClient.get<DepartmentItem[]>('/api/departments');
}

export async function fetchCategoriesApi(deptSlug?: string): Promise<CategoryItem[]> {
  const url = deptSlug ? `/api/categories?dept_slug=${encodeURIComponent(deptSlug)}` : '/api/categories';
  return apiClient.get<CategoryItem[]>(url);
}

export function useDepartmentsQuery() {
  return useQuery({
    queryKey: ['departments'],
    queryFn: fetchDepartmentsApi,
    staleTime: 1000 * 60 * 5,
  });
}

export function useCategoriesQuery(deptSlug?: string) {
  return useQuery({
    queryKey: ['categories', deptSlug ?? 'all'],
    queryFn: () => fetchCategoriesApi(deptSlug),
    staleTime: 1000 * 60 * 5,
  });
}
