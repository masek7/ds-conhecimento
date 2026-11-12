import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import type { DocumentStatus } from '@/features/documents/api/documents-api';

export interface SearchResultItem {
  id: string;
  title: string;
  slug: string;
  description?: string | null;
  status: DocumentStatus | string;
  department_name: string;
  department_slug: string;
  category_name?: string;
  category_slug?: string;
  tags?: string[];
  score?: number;
  match_locations?: string[];
  snippet?: string;
  version_number: number;
  updated_at?: string | null;
}

export interface SearchResponse {
  query?: string;
  results: SearchResultItem[];
  total: number;
}

export interface GlobalSearchParams {
  q?: string;
  dept?: string;
  cat?: string;
  tag?: string;
  status?: string;
  limit?: number;
}

export async function searchGlobalApi(
  paramsOrQuery: GlobalSearchParams | string,
  deptSlugOrSignal?: string | AbortSignal,
  maybeSignal?: AbortSignal
): Promise<SearchResponse> {
  const paramsObj: GlobalSearchParams =
    typeof paramsOrQuery === 'string'
      ? {
          q: paramsOrQuery,
          dept: typeof deptSlugOrSignal === 'string' ? deptSlugOrSignal : undefined,
        }
      : paramsOrQuery;

  const signal =
    deptSlugOrSignal instanceof AbortSignal ? deptSlugOrSignal : maybeSignal;

  const searchParams = new URLSearchParams();
  if (paramsObj.q?.trim()) searchParams.set('q', paramsObj.q.trim());
  if (paramsObj.dept) searchParams.set('dept', paramsObj.dept);
  if (paramsObj.cat) searchParams.set('cat', paramsObj.cat);
  if (paramsObj.tag) searchParams.set('tag', paramsObj.tag);
  if (paramsObj.status && paramsObj.status !== 'all') searchParams.set('status', paramsObj.status);
  if (typeof paramsObj.limit === 'number') searchParams.set('limit', String(paramsObj.limit));

  const qs = searchParams.toString();
  const response = await apiClient.get<SearchResponse>(
    qs ? `/api/search?${qs}` : '/api/search',
    { signal }
  );

  const results = Array.isArray(response?.results) ? response.results : [];
  const total = typeof response?.total === 'number' ? response.total : results.length;

  return {
    query: response?.query ?? paramsObj.q ?? '',
    results,
    total,
  };
}

export function hasActiveSearchCriteria(params: GlobalSearchParams): boolean {
  return Boolean(
    params.q?.trim() ||
      params.dept ||
      params.cat ||
      params.tag ||
      (params.status && params.status !== 'all')
  );
}

export function useGlobalSearchQuery(
  params: GlobalSearchParams & {
    enabled?: boolean;
    userId?: string | number;
  }
) {
  const normalizedQ = params.q?.trim() ?? '';
  const normalizedDept = params.dept ?? '';
  const normalizedCat = params.cat ?? '';
  const normalizedTag = params.tag ?? '';
  const normalizedStatus = params.status && params.status !== 'all' ? params.status : '';

  const isQueryActive =
    (params.enabled ?? true) &&
    hasActiveSearchCriteria({
      q: normalizedQ,
      dept: normalizedDept,
      cat: normalizedCat,
      tag: normalizedTag,
      status: normalizedStatus,
    });

  return useQuery({
    queryKey: [
      'global-search',
      params.userId ?? 'anonymous',
      normalizedQ,
      normalizedDept,
      normalizedCat,
      normalizedTag,
      normalizedStatus,
      params.limit ?? 20,
    ],
    queryFn: ({ signal }) =>
      searchGlobalApi(
        {
          q: normalizedQ,
          dept: normalizedDept || undefined,
          cat: normalizedCat || undefined,
          tag: normalizedTag || undefined,
          status: normalizedStatus || undefined,
          limit: params.limit,
        },
        signal
      ),
    enabled: isQueryActive,
    retry: false,
    staleTime: 1000 * 15,
  });
}
