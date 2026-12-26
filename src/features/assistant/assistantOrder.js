import { api } from '../../api/client';
import { createAddress, getAddresses } from '../../api/addresses.js';
import { listPaymentMethods, placeOrder } from '../customer/checkout/checkoutApi.js';
import { paymentLink } from '../customer/checkout/paymentLink.js';

const ORDER_ERRORS = {
  CHECKOUT_IN_PROGRESS: 'Đơn hàng đang được xử lý, vui lòng thử lại sau giây lát.',
  CHECKOUT_CONFLICT: 'Có xung đột khi đặt hàng, vui lòng thử lại.',
  VOUCHER_NOT_APPLICABLE: 'Voucher đã chọn không còn áp dụng được.',
  NO_ELIGIBLE_CHECKOUT_ITEMS: 'Không có sản phẩm nào đủ điều kiện để đặt hàng.',
  CHECKOUT_AMOUNT_LIMIT: 'Giá trị đơn hàng vượt giới hạn cho phép.',
};

export class AssistantOrderError extends Error {
  constructor(message, { fallbackToCheckout = false } = {}) {
    super(message);
    this.name = 'AssistantOrderError';
    this.fallbackToCheckout = fallbackToCheckout;
  }
}

const PHONE_RE = /^0\d{9}$/;

// The model's new address is only used when it is complete; the Backend validates it again.
function validNewAddress(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const recipientName = String(raw.recipientName ?? '').trim();
  const recipientPhone = String(raw.recipientPhone ?? '').trim();
  const addressText = String(raw.addressText ?? '').trim();
  if (!recipientName || !PHONE_RE.test(recipientPhone) || !addressText) return null;
  return { recipientName, recipientPhone, addressText };
}

const variantOf = (item) => String(item?.productVariantId ?? item?.variantId ?? '');

// Put exactly `items` in the cart (adding or fixing quantity) and select only them.
async function prepareCart(items) {
  let cart = await api.get('/api/me/cart');
  const ids = [];
  for (const wanted of items) {
    const variantId = String(wanted.productVariantId);
    const quantity = Number(wanted.quantity) || 1;
    const existing = (cart?.items ?? []).find((item) => variantOf(item) === variantId);
    if (!existing) {
      cart = await api.post('/api/me/cart/items', { productVariantId: variantId, quantity });
    } else if (existing.quantity !== quantity) {
      cart = await api.put(`/api/me/cart/items/${encodeURIComponent(existing.id)}/quantity`, { quantity });
    }
    ids.push(variantId);
  }
  await api.put('/api/me/cart/selection', { selected: false });
  for (const variantId of ids) {
    const row = (cart?.items ?? []).find((item) => variantOf(item) === variantId);
    if (!row) throw new AssistantOrderError('Không tìm thấy sản phẩm trong giỏ hàng.');
    await api.put(`/api/me/cart/items/${encodeURIComponent(row.id)}/selection`, { selected: true });
  }
}

// Select the right lines first so the checkout page we fall back to shows exactly this order.
async function fallbackToCheckout(items, message) {
  await prepareCart(items);
  throw new AssistantOrderError(message, { fallbackToCheckout: true });
}

// Order-placing is irreversible, so auto mode only proceeds for COD (checked here, not trusted from the model).
export async function placeAssistantOrder(payload, { auto = false } = {}) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  if (items.length === 0) {
    throw new AssistantOrderError('Chưa xác định được sản phẩm cần đặt.', { fallbackToCheckout: true });
  }
  const [addresses, methods] = await Promise.all([getAddresses(), listPaymentMethods()]);
  const method = methods.find((entry) =>
    payload.paymentMethodCode ? entry.code === payload.paymentMethodCode : entry.id === payload.paymentMethodId);
  if (!method) await fallbackToCheckout(items, 'Chưa chọn được phương thức thanh toán.');
  if (auto && method.code !== 'COD') {
    throw new AssistantOrderError('Chỉ tự đặt đơn với thanh toán khi nhận hàng.', { fallbackToCheckout: true });
  }
  // Never fall back to the default address: the customer must have picked one (or typed a new one) in chat.
  const newAddress = validNewAddress(payload.newAddress);
  let address = newAddress ? null : addresses.find((entry) => entry.id === payload.addressId);
  if (!newAddress && !address) {
    await fallbackToCheckout(items, 'Bạn chưa chọn địa chỉ giao hàng. Hãy chọn địa chỉ ở trang thanh toán.');
  }

  await prepareCart(items);
  if (newAddress) {
    try {
      address = await createAddress({ ...newAddress, isDefault: false });
    } catch (error) {
      throw new AssistantOrderError(error?.body?.detail ?? 'Không thể lưu địa chỉ giao hàng mới. Vui lòng kiểm tra lại.');
    }
    if (!address?.id) throw new AssistantOrderError('Không thể lưu địa chỉ giao hàng mới. Vui lòng kiểm tra lại.');
  }
  if (payload.voucher) await api.put('/api/me/cart/voucher', payload.voucher).catch(() => null);

  let receipt;
  try {
    receipt = await placeOrder({
      addressId: address.id,
      paymentMethodId: method.id,
      note: payload.note || undefined,
      pointsToUse: Number(payload.pointsToUse) || 0,
      idempotencyKey: crypto.randomUUID(),
    });
  } catch (error) {
    const body = error?.body ?? {};
    throw new AssistantOrderError(ORDER_ERRORS[body.code] ?? body.detail ?? 'Không thể đặt hàng, vui lòng thử lại.');
  }

  if (receipt?.paymentId) {
    return { paymentId: receipt.paymentId, paymentUrl: paymentLink(receipt) };
  }
  if (receipt?.order) return { order: receipt.order };
  throw new AssistantOrderError('Phản hồi đặt hàng không hợp lệ. Hãy kiểm tra trong "Đơn hàng của tôi".');
}
