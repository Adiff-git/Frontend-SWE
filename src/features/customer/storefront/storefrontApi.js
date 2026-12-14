import { toProductCardBase } from "../products/productMappers.js";
import { api } from "../../../api/client";
import { categories, heroSlides, brands, discoveryPrompts } from "../../../mocks/storefront";

const formatVnd = (amount) => `${new Intl.NumberFormat("vi-VN").format(Number(amount))}₫`;

export const toProductCard = (p) => ({
  ...toProductCardBase(p),
  price: p.displayPrice ? formatVnd(p.displayPrice.amount) : null,
  brand: p.brand?.name ?? "",
  category: p.category?.name ?? "",
});

export async function getStorefront() {
  // allSettled: if the products call fails, the rest of the homepage still renders
  const [recs] = await Promise.allSettled([
    api.get("/api/recommendations", { limit: 10 }, { auth: false }),
  ]);

  const productsFailed = recs.status === "rejected";
  if (productsFailed) console.error("homepage products failed:", recs.reason);

  return {
    products: productsFailed ? [] : recs.value.items.map(toProductCard),
    productsError: productsFailed,
    // Still mock: no endpoints yet (TODO: categories, brands, banners)
    categories,
    brands,
    heroSlides,
    discoveryPrompts,
  };
}