import { listProducts } from '../../../api/products.js';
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

// GET /api/products?categoryId=... — candidates for the picker grid.
export function listProductsByCategory(categoryId, { size = 12, signal } = {}) {
  const timeout = AbortSignal.timeout(15_000);
  return listProducts(
    { categoryId, size },
    { signal: signal ? AbortSignal.any([signal, timeout]) : timeout },
  );
}
