import { api } from './client.js';

const BASE = '/api/admin/order-cancellation-requests';
const VALID_STATES = new Set(['REQUESTED', 'REJECTED', 'REFUNDED']);
const MAX_JAVA_LONG = 9223372036854775807n;

function assertPositiveLongId(raw, label = 'ID yêu cầu hủy') {
  if (typeof raw === 'number' && !Number.isSafeInteger(raw)) {
    throw new Error(`${label} vượt quá giới hạn an toàn; hãy truyền dạng chuỗi.`);
  }
  const clean = typeof raw === 'bigint' ? raw.toString() : String(raw ?? '').trim();
  if (!/^[1-9][0-9]{0,18}$/.test(clean) || BigInt(clean) > MAX_JAVA_LONG) {
    throw new Error(`${label} không hợp lệ.`);
  }
  return clean;
}

export const listAdminCancellationRequests = (
  { status, page = 0, size = 20 } = {},
  options,
) => {
  const cleanStatus = typeof status === 'string' ? status.trim().toUpperCase() : '';
  const params = {
    page,
    size,
    ...(VALID_STATES.has(cleanStatus) ? { status: cleanStatus } : {}),
  };
  return api.get(BASE, params, options);
};

export const getAdminCancellationRequest = (requestId, options) => {
  try {
    const id = assertPositiveLongId(requestId);
    return api.get(`${BASE}/${encodeURIComponent(id)}`, undefined, options);
  } catch (err) {
    return Promise.reject(err);
  }
};

/**
 * Approve a paid-order cancellation request (refunds to customer points wallet).
 * Backend strictly rejects any request body (`noBody`).
 */
export const approveAdminCancellationRequest = (requestId, options) => {
  try {
    const id = assertPositiveLongId(requestId);
    return api.post(`${BASE}/${encodeURIComponent(id)}/approve`, undefined, options);
  } catch (err) {
    return Promise.reject(err);
  }
};

/**
 * Reject a paid-order cancellation request.
 * Sends optional `{ reason }` (1-500 code points, no NUL) or empty body when omitted.
 */
export const rejectAdminCancellationRequest = (requestId, { reason } = {}, options) => {
  try {
    const id = assertPositiveLongId(requestId);
    const trimmed = typeof reason === 'string' ? reason.trim() : '';
    if (trimmed && ([...trimmed].length > 500 || trimmed.includes('\u0000'))) {
      throw new Error('Lý do từ chối tối đa 500 ký tự và không chứa ký tự NUL.');
    }
    const body = trimmed ? { reason: trimmed } : undefined;
    return api.post(`${BASE}/${encodeURIComponent(id)}/reject`, body, options);
  } catch (err) {
    return Promise.reject(err);
  }
};
