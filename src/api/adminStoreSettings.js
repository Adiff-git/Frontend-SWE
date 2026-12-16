import { api, ApiError, assertSession, exactJsonNumber } from './client.js';
import { completeImageUpload, createImageUpload, uploadImageBytes } from './media.js';
import { tokens } from './tokenStore.js';

const BASE = '/api/admin/store-settings';
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_JAVA_LONG = 9223372036854775807n;
const MAX_SAFE_INT = BigInt(Number.MAX_SAFE_INTEGER);

function nullablePlainText(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function parseExpectedVersion(raw) {
  if (typeof raw === 'number') {
    if (!Number.isSafeInteger(raw) || raw < 0) {
      throw new Error('expectedVersion vượt quá giới hạn số nguyên an toàn.');
    }
    return raw;
  }
  if (typeof raw === 'bigint') {
    if (raw < 0n || raw > MAX_JAVA_LONG) {
      throw new Error('expectedVersion nằm ngoài phạm vi Java long.');
    }
    return raw <= MAX_SAFE_INT ? Number(raw) : exactJsonNumber(raw.toString());
  }
  const clean = String(raw ?? '').trim();
  if (!/^(?:0|[1-9][0-9]{0,18})$/.test(clean)) {
    throw new Error('expectedVersion phải là số nguyên không âm.');
  }
  const big = BigInt(clean);
  if (big > MAX_JAVA_LONG) {
    throw new Error('expectedVersion nằm ngoài phạm vi Java long.');
  }
  return big <= MAX_SAFE_INT ? Number(clean) : exactJsonNumber(clean);
}

export const getAdminStoreSettings = (options) => api.get(BASE, undefined, options);

const MAX_SHIPPING_FEE_VND = 10_000_000n;

function parseShippingFee(raw) {
  if (raw === undefined) return undefined;
  if (typeof raw === 'number') {
    if (!Number.isSafeInteger(raw) || raw < 0 || BigInt(raw) > MAX_SHIPPING_FEE_VND) {
      throw new Error('Phí vận chuyển phải là số nguyên từ 0 đến 10.000.000 VND.');
    }
    return raw;
  }
  if (typeof raw === 'bigint') {
    if (raw < 0n || raw > MAX_SHIPPING_FEE_VND) {
      throw new Error('Phí vận chuyển phải là số nguyên từ 0 đến 10.000.000 VND.');
    }
    return Number(raw);
  }
  const clean = String(raw ?? '').trim();
  if (!/^(?:0|[1-9][0-9]{0,7})$/.test(clean)) {
    throw new Error('Phí vận chuyển phải là số nguyên từ 0 đến 10.000.000 VND.');
  }
  const big = BigInt(clean);
  if (big > MAX_SHIPPING_FEE_VND) {
    throw new Error('Phí vận chuyển phải là số nguyên từ 0 đến 10.000.000 VND.');
  }
  return Number(clean);
}

export const replaceAdminStoreSettings = (input, options) => {
  try {
    const shippingFee = parseShippingFee(input.shippingFee);
    const paymentMethods = Array.isArray(input.paymentMethods)
      ? input.paymentMethods.map((pm) => ({
          code: String(pm?.code ?? '').trim().toUpperCase(),
          enabled: Boolean(pm?.enabled),
        }))
      : undefined;
    const payload = {
      expectedVersion: parseExpectedVersion(input.expectedVersion),
      store: {
        name: String(input.store?.name ?? '').trim(),
        hotline: nullablePlainText(input.store?.hotline),
        email: nullablePlainText(input.store?.email),
      },
      branches: (input.branches || []).map((branch) => ({
        name: String(branch.name ?? '').trim(),
        address: String(branch.address ?? '').trim(),
        phone: nullablePlainText(branch.phone),
        openingHours: nullablePlainText(branch.openingHours),
        active: Boolean(branch.active),
      })),
      banners: (input.banners || []).map((banner) => ({
        imageId: String(banner.imageId ?? '').trim(),
        title: String(banner.title ?? '').trim(),
        subtitle: nullablePlainText(banner.subtitle),
        linkPath: nullablePlainText(banner.linkPath),
        active: Boolean(banner.active),
        startsAt: banner.startsAt || null,
        endsAt: banner.endsAt || null,
      })),
      featuredProductIds: (input.featuredProductIds || []).map((id) => String(id).trim()),
      ...(shippingFee !== undefined ? { shippingFee } : {}),
      ...(paymentMethods !== undefined ? { paymentMethods } : {}),
    };
    return api.put(BASE, payload, options);
  } catch (err) {
    return Promise.reject(err);
  }
};

export const listAdminStoreSettingsRevisions = ({ page = 0, size = 20 } = {}, options) =>
  api.get(`${BASE}/revisions`, { page, size }, options);

export async function uploadAdminBannerImage(file) {
  if (!file) {
    throw new ApiError(400, 'Vui lòng chọn tệp hình ảnh.', null);
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new ApiError(400, 'Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.', null);
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    throw new ApiError(400, 'Kích thước ảnh phải từ 1 byte đến tối đa 10 MiB.', null);
  }

  const owner = tokens.getGeneration();
  const upload = await createImageUpload(file.type);
  assertSession(owner);
  await uploadImageBytes(upload.uploadUrl, file);
  assertSession(owner);
  const completed = await completeImageUpload(upload.id);
  assertSession(owner);

  return {
    imageId: completed?.id || upload.id,
    imageUrl: completed?.finalUrl || null,
  };
}
