import { api } from './client.js';

export function getProductDetail(id, options = {}) {
  return api.get(`/api/products/${encodeURIComponent(id)}`, undefined, {
    auth: false,
    signal: options?.signal,
  });
}
