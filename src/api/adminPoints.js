import { api, ApiError, exactJsonNumber } from './client.js';

const MAX_JAVA_LONG = 9223372036854775807n;
const MAX_SAFE_INT = BigInt(Number.MAX_SAFE_INTEGER);
const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_-]{16,128}$/;

function parsePositiveLong(raw, label) {
  if (typeof raw === 'number' && !Number.isSafeInteger(raw)) {
    throw new Error(`${label} vượt quá giới hạn an toàn; hãy truyền dạng chuỗi.`);
  }
  const clean = typeof raw === 'bigint' ? raw.toString() : String(raw ?? '').trim();
  if (!/^[1-9][0-9]{0,18}$/.test(clean)) {
    throw new Error(`${label} phải là số nguyên dương hợp lệ.`);
  }
  const big = BigInt(clean);
  if (big > MAX_JAVA_LONG) {
    throw new Error(`${label} vượt quá giới hạn Java long.`);
  }
  return { clean, jsonValue: big <= MAX_SAFE_INT ? Number(clean) : exactJsonNumber(clean) };
}

export function createCashOutIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `cashout_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `cashout_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export const getAdminCustomerPoints = (userId, { page = 0, size = 20 } = {}, options) => {
  try {
    const { clean } = parsePositiveLong(userId, 'ID khách hàng');
    return api.get(`/api/admin/users/${encodeURIComponent(clean)}/points`, { page, size }, options);
  } catch (err) {
    return Promise.reject(err);
  }
};

/**
 * Record a store cash-out and deduct from the customer's points balance.
 * Requires Idempotency-Key header ([A-Za-z0-9_-]{16,128}) and exact 2-key body { amountVnd, note }.
 */
export const cashOutAdminCustomerPoints = (
  userId,
  { amountVnd, note, idempotencyKey } = {},
  options,
) => {
  try {
    const { clean: userIdText } = parsePositiveLong(userId, 'ID khách hàng');
    const { jsonValue: amountJson } = parsePositiveLong(amountVnd, 'Số tiền rút (VND)');
    const cleanKey = String(idempotencyKey ?? '').trim();
    if (!IDEMPOTENCY_KEY_RE.test(cleanKey)) {
      throw new Error('Idempotency-Key phải gồm 16–128 ký tự (A-Z, a-z, 0-9, _ hoặc -).');
    }
    const cleanNote = String(note ?? '').trim();
    if (!cleanNote || [...cleanNote].length > 500 || cleanNote.includes('\u0000')) {
      throw new Error('Ghi chú rút tiền bắt buộc (1–500 ký tự, không chứa ký tự NUL).');
    }
    return api.post(
      `/api/admin/users/${encodeURIComponent(userIdText)}/points/cash-out`,
      { amountVnd: amountJson, note: cleanNote },
      {
        ...options,
        headers: {
          ...(options?.headers || {}),
          'Idempotency-Key': cleanKey,
        },
      },
    ).then((entry) => {
      if (entry?.type !== 'CASH_OUT' || String(entry.amountVnd) !== '-' + String(amountJson)) {
        throw new ApiError(502, 'Chưa xác nhận được kết quả rút tiền. Vui lòng thử lại với cùng mã giao dịch.');
      }
      return entry;
    });
  } catch (err) {
    return Promise.reject(err);
  }
};
