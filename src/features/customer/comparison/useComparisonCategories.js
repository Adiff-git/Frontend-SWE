import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listCategories } from './comparisonApi.js';

/** Leaf categories only: products are assigned to these, and compare needs one shared category. */
export default function useComparisonCategories() {
  const query = useQuery({
    queryKey: ['comparison', 'categories'],
    queryFn: ({ signal }) => listCategories({ signal }),
    staleTime: 10 * 60_000,
  });

  const categories = useMemo(() => {
    const all = query.data ?? [];
    const parents = new Set(all.map((c) => c.parentCategoryId).filter(Boolean));
    return all.filter((c) => !parents.has(c.id));
  }, [query.data]);

  return { categories, loading: query.isFetching, error: query.error ?? null };
}