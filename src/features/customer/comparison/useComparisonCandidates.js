import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getProductDetail } from '../../../api/products.js';
import { listProductsByCategory } from './comparisonApi.js';
import { toCandidate } from './comparisonMapper.js';

/**
 * Products the user can still add to the comparison (same category only,
 * which is also what the compare endpoint requires).
 * `knownCategoryId` comes from an already loaded comparison; with a single
 * selected product we look the category up from its detail.
 *
 * No `select` option on purpose: mapping happens in useMemo on the raw query
 * data, so nothing here can produce a new object on every render.
 */
export default function useComparisonCandidates({ ids, knownCategoryId }) {
  const firstId = ids[0];

  const categoryQuery = useQuery({
    queryKey: ['comparison', 'product-category', firstId],
    queryFn: ({ signal }) => getProductDetail(firstId, { signal }),
    enabled: !knownCategoryId && Boolean(firstId),
    staleTime: 5 * 60_000,
  });

  const categoryId = knownCategoryId ?? categoryQuery.data?.category?.id ?? null;

  const listQuery = useQuery({
    queryKey: ['comparison', 'candidates', categoryId],
    queryFn: ({ signal }) => listProductsByCategory(categoryId, { signal }),
    enabled: Boolean(categoryId),
    staleTime: 60_000, // image URLs are signed for ~5 minutes
  });

  const candidates = useMemo(
    () => (listQuery.data?.items ?? []).map(toCandidate),
    [listQuery.data],
  );

  return {
    categoryId,
    candidates,
    loading: categoryQuery.isLoading || listQuery.isLoading,
    error: categoryQuery.error ?? listQuery.error ?? null,
  };
}
