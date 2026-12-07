import { api } from '../../../api/client.js';

export const getCart = () => api.get("/api/me/cart");
export const listAddresses = () => api.get("/api/me/addresses");
export const createAddress = (payload) => api.post("/api/me/addresses", payload);
export const listPaymentMethods = () => api.get("/api/me/payment-methods");
export const listVouchers = () => api.get("/api/me/vouchers?size=100");
export const applyVoucher = (walletEntitlementId) =>
  api.put("/api/me/cart/voucher", { walletEntitlementId });
export const removeVoucher = () => api.delete("/api/me/cart/voucher");

export const placeOrder = ({ addressId, paymentMethodId, idempotencyKey }) =>
  api.post("/api/me/cart/checkout", { addressId, paymentMethodId }, {
    headers: { "Idempotency-Key": idempotencyKey },
  });