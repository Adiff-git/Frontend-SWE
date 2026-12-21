import { useContext, useEffect, useMemo, useRef } from 'react';
import { AuthContext } from '../auth/authContext';
import { trackBehavior } from '../behavior/trackBehavior';
import { useQuery } from '@tanstack/react-query';
import { getProductDetail } from '../../../api/products.js';
import { listCandidateProducts } from './comparisonApi.js';
import { toCandidate } from './comparisonMapper.js';

const MAX_QUERY_TOKENS = 16; // backend rejects more than 16 tokens

const normalizeQuery = (text) =>
  (text ?? '').trim().split(/\s+/).filter(Boolean).slice(0, MAX_QUERY_TOKENS).join(' ');

/**
 * Products the user can still add to the comparison.
 * - Once something is selected, the category is locked to it (compare requires one category).
 * - Otherwise the user's `chosenCategoryId` and/or `query` drive the list.
 * - Nothing is fetched until there is a category or a query.
 *
 * No `select` on purpose: mapping happens in useMemo on the raw data.
 */
export default function useComparisonCandidates({
  ids,
  knownCategoryId,
  chosenCategoryId,
  query,
  size,
}) {
  const firstId = ids[0];

  const lockQuery = useQuery({
    queryKey: ['comparison', 'product-category', firstId],
    queryFn: ({ signal }) => getProductDetail(firstId, { signal }),
    enabled: !knownCategoryId && Boolean(firstId),
    staleTime: 5 * 60_000,
  });

  const lockedCategoryId = knownCategoryId ?? lockQuery.data?.category?.id ?? null;
  // Selected products exist but their category isn't known yet: don't fetch with the wrong one.
  const waitingForLock = Boolean(firstId) && !lockedCategoryId && lockQuery.isFetching;

  const categoryId = lockedCategoryId ?? chosenCategoryId ?? null;
  const q = normalizeQuery(query);
  const auth = useContext(AuthContext);
  const previousQuery = useRef('');

  // Count the debounced search once, independently of filters, retries and cache hits.
  useEffect(() => {
    if (previousQuery.current === q) return;
    previousQuery.current = q;
    if (q) void trackBehavior(auth, { eventType: 'SEARCH', searchQuery: q });
  }, [auth, q]);

  const listQuery = useQuery({
    queryKey: ['comparison', 'candidates', categoryId, q, size],
    queryFn: ({ signal }) => listCandidateProducts({ categoryId, q, size, signal }),
    enabled: !waitingForLock && Boolean(categoryId || q),
    staleTime: 60_000, // image URLs are signed for ~5 minutes
  });

  const candidates = useMemo(
    () => (listQuery.data?.items ?? []).map(toCandidate),
    [listQuery.data],
  );

  return {
    categoryId,
    lockedCategoryId,
    hasFilter: Boolean(categoryId || q),
    candidates,
    hasMore: (listQuery.data?.totalItems ?? 0) > size,
    loading: lockQuery.isFetching || listQuery.isFetching,
    error: lockQuery.error ?? listQuery.error ?? null,
  };
}
