import { toProductCardBase } from "../products/productMappers.js";
import { listProducts } from "../../../api/products.js";

const SORT_MAP = {
  "price-low": "price-asc",
  "price-high": "price-desc",
  "name-asc": "name-asc",
  "name-desc": "name-desc",
};
export const PAGE_SIZE = 20;

function buildSpecFilters(specs) {
  const groups = Object.entries(specs).map(([key, predicate]) => ({
    key, alternatives: [predicate],
  }));
  return groups.length ? JSON.stringify(groups) : undefined;
}

export async function getCategoryProducts({ categoryId, filters, sort, page, q }) {
  const data = await listProducts({
    q: q?.trim() || undefined,
    categoryId,
    // The API rejects an empty brandId, so leave it out when nothing is picked
    brandId: filters.brands.length ? filters.brands : undefined,
    // The API only accepts specFilters together with a categoryId
    specFilters: categoryId ? buildSpecFilters(filters.specs) : undefined,
    minPrice: filters.minPrice?.toString(),
    maxPrice: filters.maxPrice?.toString(),
    sort: SORT_MAP[sort],
    page: page - 1,
    size: PAGE_SIZE,
  });
  return { items: data.items.map(item => toProductCardBase(item)), total: data.totalItems };
}
