import { api } from './client.js';

const BASE = '/api/admin/sales/overview';

function cleanText(value) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export const getAdminSalesOverview = (
  { from, to, page = 0, size = 20, sort = 'units', categoryId, q } = {},
  options,
) => {
  const cleanFrom = cleanText(from);
  const cleanTo = cleanText(to);
  const params = {
    page,
    size,
    sort: sort === 'value' ? 'value' : 'units',
    categoryId: cleanText(categoryId),
    q: cleanText(q),
    ...(cleanFrom && cleanTo ? { from: cleanFrom, to: cleanTo } : {}),
  };
  return api.get(BASE, params, options);
};
