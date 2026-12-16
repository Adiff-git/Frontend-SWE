import { api } from '../../../api/client.js';

export const getCart = () => api.get("/api/me/cart");
export const listPaymentMethods = () => api.get("/api/me/payment-methods");
export const listVouchers = () => api.get("/api/me/vouchers?size=100");
export const applyVoucher = (walletEntitlementId) =>
  api.put("/api/me/cart/voucher", { walletEntitlementId });
export const removeVoucher = () => api.delete("/api/me/cart/voucher");

export const getPoints = () => api.get("/api/me/points");
export const getStore = () => api.get("/api/store", undefined, { auth: false });
export const getPayment = (id) => api.get("/api/me/checkout/payments/" + id);
export const verifyReturn = (search) =>
  api.get("/api/payments/vnpay/return" + search, undefined, { auth: false });

export const placeOrder = ({ addressId, paymentMethodId, note, pointsToUse, idempotencyKey }) =>
  api.post("/api/me/cart/checkout", { addressId, paymentMethodId, note, pointsToUse }, {
    headers: { "Idempotency-Key": idempotencyKey },
  });
