import { api } from './client.js';

const BASE = '/api/admin/orders';

function cleanText(value) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export const listAdminOrders = (
  { page = 0, size = 20, status, orderNumber, from, to, sort = 'newest' } = {},
  options,
) => {
  const params = {
    page,
    size,
    sort: sort === 'oldest' ? 'oldest' : 'newest',
    status: cleanText(status),
    orderNumber: cleanText(orderNumber),
    from: cleanText(from),
    to: cleanText(to),
  };
  return api.get(BASE, params, options);
};

export const getAdminOrder = (orderId, options) =>
  api.get(`${BASE}/${encodeURIComponent(orderId)}`, undefined, options);

export const updateAdminOrderStatus = (orderId, { status, reason } = {}, options) => {
  if (status !== 'CANCELLED') {
    return api.patch(`${BASE}/${encodeURIComponent(orderId)}/status`, { status }, options);
  }
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  return api.patch(
    `${BASE}/${encodeURIComponent(orderId)}/status`,
    {
      status: 'CANCELLED',
      ...(trimmedReason ? { reason: trimmedReason } : {}),
    },
    options,
  );
};
