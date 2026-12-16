import { api, exactJsonNumber } from './client.js';

const BASE = '/api/admin/vouchers';
const MAX_JAVA_LONG = 9223372036854775807n;
const MAX_SAFE_INT = BigInt(Number.MAX_SAFE_INTEGER);

function cleanText(value) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function nullableText(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function toExactJsonLong(value, label, { allowZero = true, allowNull = false } = {}) {
  if (value === undefined) return undefined;
  if (value === null || value === '') {
    if (allowNull) return null;
    throw new Error(`${label} là bắt buộc.`);
  }
  let clean;
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new Error(`${label} vượt quá giới hạn số nguyên an toàn của JavaScript; hãy truyền dạng chuỗi.`);
    }
    clean = String(value);
  } else if (typeof value === 'bigint') {
    clean = value.toString();
  } else {
    clean = String(value).trim();
  }
  const re = allowZero ? /^(?:0|[1-9][0-9]{0,18})$/ : /^[1-9][0-9]{0,18}$/;
  if (!re.test(clean)) {
    throw new Error(`${label} không hợp lệ.`);
  }
  const big = BigInt(clean);
  if (big > MAX_JAVA_LONG) {
    throw new Error(`${label} vượt quá giới hạn Java long.`);
  }
  return big <= MAX_SAFE_INT ? Number(clean) : exactJsonNumber(clean);
}

function toExactJsonMoney(value, label, { allowZero = true, allowNull = false } = {}) {
  if (value === undefined) return undefined;
  if (value === null || value === '') {
    if (allowNull) return null;
    throw new Error(`${label} là bắt buộc.`);
  }
  let clean;
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new Error(`${label} vượt quá giới hạn số nguyên an toàn của JavaScript; hãy truyền dạng chuỗi.`);
    }
    clean = String(value);
  } else if (typeof value === 'bigint') {
    clean = value.toString();
  } else {
    clean = String(value).trim();
  }
  const re = allowZero ? /^(?:0|[1-9][0-9]{0,29})$/ : /^[1-9][0-9]{0,29}$/;
  if (!re.test(clean)) {
    throw new Error(`${label} phải là số nguyên VND hợp lệ (tối đa 30 chữ số).`);
  }
  const big = BigInt(clean);
  return big <= MAX_SAFE_INT ? Number(clean) : exactJsonNumber(clean);
}

function toExactJsonDecimal(value, label, { percentageOnly = false } = {}) {
  let clean;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(`${label} phải lớn hơn 0.`);
    }
    if ((Number.isInteger(value) && !Number.isSafeInteger(value)) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
      throw new Error(`${label} vượt quá giới hạn số nguyên an toàn của JavaScript; hãy truyền dạng chuỗi.`);
    }
    clean = String(value);
    if (/[eE]/.test(clean)) {
      throw new Error(`${label} phần trăm tối đa 2 chữ số thập phân.`);
    }
  } else if (typeof value === 'bigint') {
    if (value <= 0n) {
      throw new Error(`${label} phải lớn hơn 0.`);
    }
    clean = value.toString();
  } else {
    clean = String(value ?? '').trim();
  }
  if (!/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(clean)) {
    throw new Error(`${label} không hợp lệ.`);
  }
  const [intRaw, fracRaw = ''] = clean.split('.');
  const trimmedFrac = fracRaw.replace(/0+$/, '');
  if (intRaw === '0' && !trimmedFrac) {
    throw new Error(`${label} phải lớn hơn 0.`);
  }
  if (intRaw.length > 30) {
    throw new Error(`${label} vượt quá giới hạn tối đa 30 chữ số.`);
  }
  if (percentageOnly || trimmedFrac.length > 0) {
    if (trimmedFrac.length > 2) {
      throw new Error(`${label} phần trăm tối đa 2 chữ số thập phân.`);
    }
    const scaledHundredths = BigInt(intRaw) * 100n + BigInt(trimmedFrac.padEnd(2, '0'));
    if (scaledHundredths <= 0n || scaledHundredths > 10000n) {
      throw new Error(`${label} phần trăm phải nằm trong khoảng (0, 100].`);
    }
    const normalized = trimmedFrac ? `${intRaw}.${trimmedFrac}` : intRaw;
    return Number(normalized);
  }
  const big = BigInt(intRaw);
  return big <= MAX_SAFE_INT ? Number(intRaw) : exactJsonNumber(intRaw);
}

export const listAdminVouchers = (
  { q, type, status, sort = 'NEWEST', page = 0, size = 20 } = {},
  options,
) =>
  api.get(
    BASE,
    {
      q: cleanText(q),
      type: cleanText(type),
      status: cleanText(status),
      sort: cleanText(sort) || 'NEWEST',
      page,
      size,
    },
    options,
  );

export const getAdminVoucher = (voucherId, options) =>
  api.get(`${BASE}/${encodeURIComponent(voucherId)}`, undefined, options);

export const createAdminVoucher = (definition, options) => {
  try {
    const discountType = definition.discountType;
    if (
      definition.claimableByCode !== undefined &&
      typeof definition.claimableByCode !== 'boolean'
    ) {
      throw new Error('claimableByCode phải là giá trị boolean.');
    }
    const payload = {
      code: String(definition.code ?? '').trim().toUpperCase(),
      title: String(definition.title ?? '').trim(),
      description: nullableText(definition.description ?? null),
      discountType,
      discountValue:
        discountType === 'FIXED_AMOUNT'
          ? toExactJsonMoney(definition.discountValue, 'Mức giảm cố định', { allowZero: false })
          : toExactJsonDecimal(definition.discountValue, 'Mức giảm phần trăm', { percentageOnly: true }),
      minimumSubtotal: toExactJsonMoney(definition.minimumSubtotal ?? 0, 'Đơn tối thiểu', {
        allowZero: true,
      }),
      maximumDiscount:
        discountType === 'PERCENTAGE'
          ? toExactJsonMoney(definition.maximumDiscount ?? null, 'Giảm tối đa', {
              allowZero: true,
              allowNull: true,
            })
          : null,
      validFrom: definition.validFrom || null,
      validUntil: definition.validUntil || null,
      globalUsageLimit: toExactJsonLong(definition.globalUsageLimit ?? null, 'Tổng lượt dùng', {
        allowZero: false,
        allowNull: true,
      }),
      perCustomerUsageLimit: toExactJsonLong(
        definition.perCustomerUsageLimit ?? null,
        'Giới hạn mỗi khách',
        { allowZero: false, allowNull: true },
      ),
      enabled: Boolean(definition.enabled ?? true),
      ...(definition.claimableByCode !== undefined
        ? { claimableByCode: definition.claimableByCode }
        : {}),
      ...(definition.categoryId !== undefined
        ? { categoryId: nullableText(definition.categoryId) }
        : {}),
    };
    return api.post(BASE, payload, options);
  } catch (err) {
    return Promise.reject(err);
  }
};

export const updateAdminVoucher = (voucherId, patch, options) => {
  try {
    const payload = {};
    const allowedKeys = [
      'code',
      'title',
      'description',
      'discountType',
      'discountValue',
      'minimumSubtotal',
      'maximumDiscount',
      'validFrom',
      'validUntil',
      'globalUsageLimit',
      'perCustomerUsageLimit',
      'claimableByCode',
      'categoryId',
    ];

    for (const key of allowedKeys) {
      if (!Object.prototype.hasOwnProperty.call(patch, key) || patch[key] === undefined) continue;
      const value = patch[key];
      if (key === 'code') {
        payload.code = String(value).trim().toUpperCase();
      } else if (key === 'title') {
        payload.title = String(value).trim();
      } else if (key === 'description') {
        payload.description = nullableText(value);
      } else if (key === 'discountValue') {
        payload.discountValue =
          patch.discountType === 'FIXED_AMOUNT'
            ? toExactJsonMoney(value, 'Mức giảm cố định', { allowZero: false })
            : toExactJsonDecimal(value, 'Mức giảm', {
                percentageOnly: patch.discountType === 'PERCENTAGE',
              });
      } else if (key === 'minimumSubtotal') {
        payload.minimumSubtotal = toExactJsonMoney(value, 'Đơn tối thiểu', { allowZero: true });
      } else if (key === 'maximumDiscount') {
        payload.maximumDiscount = toExactJsonMoney(value, 'Giảm tối đa', {
          allowZero: true,
          allowNull: true,
        });
      } else if (key === 'globalUsageLimit' || key === 'perCustomerUsageLimit') {
        payload[key] = toExactJsonLong(value, key, { allowZero: false, allowNull: true });
      } else if (key === 'validFrom' || key === 'validUntil') {
        payload[key] = value || null;
      } else if (key === 'claimableByCode') {
        if (typeof value !== 'boolean') {
          throw new Error('claimableByCode phải là giá trị boolean.');
        }
        payload.claimableByCode = value;
      } else if (key === 'categoryId') {
        payload.categoryId = nullableText(value);
      } else {
        payload[key] = value;
      }
    }

    if (payload.discountType === 'FIXED_AMOUNT') {
      payload.maximumDiscount = null;
    }

    if (Object.keys(payload).length === 0) {
      return Promise.reject(new Error('Không có thay đổi nào để cập nhật.'));
    }

    return api.patch(`${BASE}/${encodeURIComponent(voucherId)}`, payload, options);
  } catch (err) {
    return Promise.reject(err);
  }
};

export const setAdminVoucherStatus = (voucherId, enabled, options) =>
  api.patch(`${BASE}/${encodeURIComponent(voucherId)}/status`, { enabled: Boolean(enabled) }, options);

export const grantAdminVoucher = (voucherId, customerId, options) => {
  if (typeof customerId === 'number' && !Number.isSafeInteger(customerId)) {
    return Promise.reject(
      new Error('ID khách hàng số vượt quá giới hạn an toàn; hãy truyền chuỗi chính xác.'),
    );
  }
  const clean = typeof customerId === 'bigint' ? customerId.toString() : String(customerId ?? '').trim();
  if (!/^[1-9][0-9]{0,18}$/.test(clean) || BigInt(clean) > MAX_JAVA_LONG) {
    return Promise.reject(new Error('ID khách hàng không hợp lệ.'));
  }
  return api.post(
    `${BASE}/${encodeURIComponent(voucherId)}/grants`,
    `{"customerId":${clean}}`,
    { ...options, rawBody: true },
  );
};
