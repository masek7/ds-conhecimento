import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export interface HealthStatusResponse {
  status: 'healthy' | 'degraded' | string;
  service: string;
  database: string;
}

export async function fetchSystemHealth(signal?: AbortSignal): Promise<HealthStatusResponse> {
  return apiClient.get<HealthStatusResponse>('/api/health', { signal });
}

export function useSystemHealthQuery(enabled = true) {
  return useQuery({
    queryKey: ['system', 'health'] as const,
    queryFn: ({ signal }) => fetchSystemHealth(signal),
    enabled,
    staleTime: 30_000,
    retry: 1,
  });
}
