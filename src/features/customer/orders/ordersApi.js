import { api } from "../../../api/client.js";

export const getOrder = (orderId) => api.get(`/api/me/orders/${orderId}`);