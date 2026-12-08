import { useCallback, useEffect, useState } from 'react';
import { compareProducts } from './comparisonApi.js';
import { MIN_COMPARE, toComparisonProducts } from './comparisonMapper.js';

/**
 * Loads a comparison for `ids` (needs 2+ ids).
 * Returns { products, loading, error, reload }.
 * error is an ApiError (404 = a product is unavailable, 400 = e.g. different categories).
 */
export default function useComparison(ids) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ tag: null, products: [], error: null });

  const key = ids.join(',');
  const tag = `${key}#${attempt}`;
  const enabled = ids.length >= MIN_COMPARE;

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();

    compareProducts(key.split(','), { signal: controller.signal })
      .then((data) => setResult({ tag, products: toComparisonProducts(data), error: null }))
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        setResult({ tag, products: [], error });
      });

    return () => controller.abort();
  }, [key, attempt, enabled, tag]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  if (!enabled) return { products: [], loading: false, error: null, reload };
  const loading = result.tag !== tag;
  return {
    products: loading ? [] : result.products,
    loading,
    error: loading ? null : result.error,
    reload,
  };
}