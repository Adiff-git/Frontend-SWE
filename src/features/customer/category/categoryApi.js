import { api } from "../../../api/client";
import { initialCategoryFilters } from "./categoryDefault";

const SORT_MAP = { "price-low": "price-asc", "price-high": "price-desc" };
export const PAGE_SIZE = 20;

export const SCREEN_RANGES = {
  "13 - 14 inch": { min: 13, max: 14.9 },
  "15 - 16 inch": { min: 15, max: 16.9 },
};

const toProductCard = (p) => ({
  id: p.id,
  name: p.name,
  image: p.primaryImageUrl,
  price: p.displayPrice ? Number(p.displayPrice.amount) : null,
  inStock: p.availability?.status === "IN_STOCK",
  status: p.availability?.status === "IN_STOCK" ? "Sẵn hàng" : "Hết hàng",
  variantId: p.representativeVariantId,
  // brand and specs are not in the listing API (TODO)
});

function buildSpecFilters({ minRam, cpus = [], screens = [] }) {
  const groups = [];
  if (minRam > 0)
    groups.push({ key: "physical_ram", alternatives: [{ op: "gte", value: minRam, unit: "GB" }] });
  if (cpus.length)
    groups.push({ key: "cpu_family", alternatives: cpus.slice(0, 4).map((value) => ({ op: "eq", value })) });
  if (screens.length)
    groups.push({
      key: "display_diagonal",
      alternatives: screens.map((s) => ({ op: "between", ...SCREEN_RANGES[s], unit: "inch" })),
    });
  return groups.length ? JSON.stringify(groups) : undefined;
}

export function getCategories() {
  return api.get("/api/categories", {}, { auth: false });
}

export async function getCategoryProducts({ categoryId, filters, sort, page }) {
  const { minPrice, maxPrice } = initialCategoryFilters;
  const data = await api.get(
    "/api/products",
    {
      categoryId,
      // The API rejects an empty brandId, so leave it out when nothing is picked
      brandId: filters.brands.length ? filters.brands : undefined,
      // The API only accepts specFilters together with a categoryId
      specFilters: categoryId ? buildSpecFilters(filters) : undefined,
      minPrice: filters.minPrice > minPrice ? String(filters.minPrice) : undefined,
      maxPrice: filters.maxPrice < maxPrice ? String(filters.maxPrice) : undefined,
      sort: SORT_MAP[sort],
      page: page - 1,
      size: PAGE_SIZE,
    },
    { auth: false },
  );
  return { items: data.items.map(toProductCard), total: data.totalItems };
}