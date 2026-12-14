import { api } from '../../../api/client.js';

export const getCart = () => api.get("/api/me/cart");
export const listPaymentMethods = () => api.get("/api/me/payment-methods");
export const listVouchers = () => api.get("/api/me/vouchers?size=100");
export const applyVoucher = (walletEntitlementId) =>
  api.put("/api/me/cart/voucher", { walletEntitlementId });
export const removeVoucher = () => api.delete("/api/me/cart/voucher");

export const placeOrder = ({ addressId, paymentMethodId, note, idempotencyKey }) =>
  api.post("/api/me/cart/checkout", { addressId, paymentMethodId, note }, {
    headers: { "Idempotency-Key": idempotencyKey },
  });
