import { useMemo } from 'react';
import useCategories from '../category/useCategories';

/** Leaf categories only: products are assigned to these, and compare needs one shared category. */
export default function useComparisonCategories() {
  const query = useCategories();

  const categories = useMemo(() => {
    const all = query.data ?? [];
    const parents = new Set(all.map((c) => c.parentCategoryId).filter(Boolean));
    return all.filter((c) => !parents.has(c.id));
  }, [query.data]);

  return { categories, loading: query.isFetching, error: query.error ?? null };
}