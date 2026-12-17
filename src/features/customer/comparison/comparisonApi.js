import { listProducts } from '../../../api/products.js';
import { api } from '../../../api/client.js';

// POST /api/products/compare — public, 2..4 products, all in the same category.
export function compareProducts(ids, { signal } = {}) {
  return api.post(
    '/api/products/compare',
    { items: ids.map((productId) => ({ productId })) },
    { auth: false, signal },
  );
}

// GET /api/categories — flat list: { id, name, parentCategoryId }
export function listCategories({ signal } = {}) {
  return api.get('/api/categories', undefined, { auth: false, signal });
}

// GET /api/products — candidates for the picker grid (category and/or text query).
export function listCandidateProducts({ categoryId, q, size = 12, signal } = {}) {
  const timeout = AbortSignal.timeout(15_000);
  return listProducts(
    { categoryId, q, size },
    { signal: signal ? AbortSignal.any([signal, timeout]) : timeout },
  );
}