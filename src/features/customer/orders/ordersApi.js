import { api } from "../../../api/client.js";

export const listOrders = ({ page = 0, status } = {}) =>
  api.get("/api/me/orders", { page, size: 20, status });

export const getOrder = (orderId) => api.get(`/api/me/orders/${orderId}`);
export const cancelOrder = (orderId) => api.post(`/api/me/orders/${orderId}/cancel`);
