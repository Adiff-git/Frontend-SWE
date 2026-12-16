import { toProductCardBase } from "../products/productMappers.js";
import { listProducts } from "../../../api/products.js";
import { api } from "../../../api/client";
import { initialCategoryFilters } from "./categoryDefault";

const SORT_MAP = {
  "price-low": "price-asc",
  "price-high": "price-desc",
  "name-asc": "name-asc",
  "name-desc": "name-desc",
};
export const PAGE_SIZE = 20;

function screenRanges(min, max) {
  return {
    [`Dưới ${min} inch`]: { op: "lt", value: min },
    [`${min}–${max} inch`]: { op: "between", min, max },
    [`Trên ${max} inch`]: { op: "gt", value: max },
  };
}

export const SCREEN_RANGES = {
  laptop: screenRanges(13, 15),
  tablet: screenRanges(9, 11),
};
const screenPredicates = { ...SCREEN_RANGES.laptop, ...SCREEN_RANGES.tablet };

const toProductCard = (p) => ({
  ...toProductCardBase(p),
  price: p.displayPrice ? Number(p.displayPrice.amount) : null,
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
      alternatives: screens.map((s) => ({ ...screenPredicates[s], unit: "inch" })),
    });
  return groups.length ? JSON.stringify(groups) : undefined;
}

export function getCategories() {
  return api.get("/api/categories", {}, { auth: false });
}

export async function getCategoryProducts({ categoryId, filters, sort, page, q }) {
  const { minPrice, maxPrice } = initialCategoryFilters;
  const data = await listProducts({
    q: q?.trim() || undefined,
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
  });
  return { items: data.items.map(toProductCard), total: data.totalItems };
}
