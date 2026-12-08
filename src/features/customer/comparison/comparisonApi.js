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