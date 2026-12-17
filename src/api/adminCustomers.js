import { api } from './client.js';

const BASE = '/api/admin/customers';

function cleanText(value) {
  if (value === undefined || value === null) return undefined;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : undefined;
}

export const listAdminCustomers = (
  { page = 0, size = 20, sort = 'newest', id, username, email, displayName, phone, status, from, to } = {},
  options,
) => {
  const params = {
    page,
    size,
    sort: sort === 'oldest' ? 'oldest' : 'newest',
    id: cleanText(id),
    username: cleanText(username),
    email: cleanText(email),
    displayName: cleanText(displayName),
    phone: cleanText(phone),
    status: cleanText(status),
    from: cleanText(from),
    to: cleanText(to),
  };
  return api.get(BASE, params, options);
};

export const getAdminCustomer = (customerId, options) =>
  api.get(`${BASE}/${encodeURIComponent(customerId)}`, undefined, options);

export const suspendAdminCustomer = (customerId, { reason, internalNote } = {}, options) =>
  api.patch(
    `${BASE}/${encodeURIComponent(customerId)}/status`,
    {
      status: 'SUSPENDED',
      reason: String(reason ?? '').trim(),
      internalNote: String(internalNote ?? '').trim(),
    },
    options,
  );

export const reactivateAdminCustomer = (customerId, { identityVerified, verificationCaseReference } = {}, options) =>
  api.patch(
    `${BASE}/${encodeURIComponent(customerId)}/status`,
    {
      status: 'ACTIVE',
      identityVerified: Boolean(identityVerified),
      verificationCaseReference: String(verificationCaseReference ?? '').trim(),
    },
    options,
  );
