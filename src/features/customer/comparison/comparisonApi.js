import { api } from '../../../api/client.js';

// POST /api/products/compare — public, 2..4 products, all in the same category.
// Omitting variantId lets the backend choose the variant for that product.
export function compareProducts(ids, { signal } = {}) {
  return api.post(
    '/api/products/compare',
    { items: ids.map((productId) => ({ productId })) },
    { auth: false, signal },
  );
}

// GET /api/products/{id} — only used to learn the category of the first selected product.
export function getProductDetail(id, { signal } = {}) {
  return api.get(`/api/products/${id}`, undefined, { auth: false, signal });
}

// GET /api/products?categoryId=... — candidates for the picker grid.
export function listProductsByCategory(categoryId, { size = 12, signal } = {}) {
  const timeout = AbortSignal.timeout(15_000);
  return api.get(
    '/api/products',
    { categoryId, size },
    { auth: false, signal: signal ? AbortSignal.any([signal, timeout]) : timeout },
  );
}