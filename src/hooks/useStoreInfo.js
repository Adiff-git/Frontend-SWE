import { useContext } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { api } from '../api/client';

export const PUBLIC_STORE_QUERY_KEY = ['publicStore'];
const DEFAULT_STORE_NAME = 'Chạm Tech';
const FALLBACK_QUERY_CLIENT = new QueryClient();

export function getPublicStore(signal) {
  return api.get('/api/store', undefined, { auth: false, signal });
}

export function toTelHref(phone) {
  const normalized = String(phone || '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  return /\d/.test(normalized) ? `tel:${normalized}` : null;
}

export function toMailtoHref(email) {
  const trimmed = String(email || '').trim();
  if (!trimmed || /[\s?&]/.test(trimmed)) return null;
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed) ? `mailto:${trimmed}` : null;
}

export function useStoreInfo() {
  const contextClient = useContext(QueryClientContext);
  const { data, isLoading, isError } = useQuery(
    {
      queryKey: PUBLIC_STORE_QUERY_KEY,
      queryFn: ({ signal }) => getPublicStore(signal),
      enabled: Boolean(contextClient),
      staleTime: 60_000,
      retry: false,
      refetchOnWindowFocus: false,
    },
    contextClient || FALLBACK_QUERY_CLIENT,
  );

  const storeName = data?.store?.name?.trim() || DEFAULT_STORE_NAME;
  const hotline = data?.store?.hotline?.trim() || '';
  const email = data?.store?.email?.trim() || '';
  const branches = Array.isArray(data?.branches)
    ? data.branches.filter((b) => b && (b.name || b.address || b.phone))
    : [];

  return {
    storeName,
    hotline,
    email,
    branches,
    isLoading,
    isError,
  };
}

export default useStoreInfo;
