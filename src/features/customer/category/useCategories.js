import { useQuery } from '@tanstack/react-query';
import { api } from '../../../api/client';

const catalogOptions = { staleTime: 5 * 60_000, retry: false };

export default function useCategories() {
  return useQuery({
    ...catalogOptions,
    queryKey: ['catalog', 'categories'],
    queryFn: ({ signal }) => api.get('/api/categories', {}, { auth: false, signal }),
  });
}

// The category endpoint includes brands, so no second brand request is needed.
export function useCatalogFilters(categoryId) {
  return useQuery({
    ...catalogOptions,
    queryKey: ['catalog', 'filters', categoryId ?? null],
    queryFn: async ({ signal }) => {
      const options = { auth: false, signal };
      if (categoryId) return api.get('/api/categories/' + encodeURIComponent(categoryId) + '/filters', {}, options);
      const brands = await api.get('/api/brands', {}, options);
      return { brands };
    },
  });
}
