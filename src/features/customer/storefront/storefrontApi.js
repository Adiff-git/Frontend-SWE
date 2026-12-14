import { toProductCardBase } from "../products/productMappers.js";
import { api } from "../../../api/client";

const formatVnd = (amount) => `${new Intl.NumberFormat("vi-VN").format(Number(amount))}₫`;

export const toProductCard = (p) => ({
  ...toProductCardBase(p),
  price: p.displayPrice ? formatVnd(p.displayPrice.amount) : null,
  category: p.category?.name ?? "",
});

async function loadRecommendations(personalized, signal) {
  const path = personalized ? "/api/me/recommendations" : "/api/recommendations";
  const response = await api.get(path, { limit: 10 }, { auth: personalized, signal });
  return response.items.map(toProductCard);
}

export async function getRecommendations(personalized, signal) {
  if (personalized) {
    try {
      return { products: await loadRecommendations(true, signal), personalized: true };
    } catch (error) {
      if (signal.aborted || error.code === "SESSION_CHANGED") throw error;
    }
  }
  return { products: await loadRecommendations(false, signal), personalized: false };
}
