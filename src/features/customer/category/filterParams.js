import { initialCategoryFilters } from "./categoryDefault";

export function readFilters(params) {
  const price = (key) => {
    const value = params.get(key);
    return /^\d+$/.test(value ?? "") ? Number(value) : null;
  };

  let specs = {};
  try {
    const parsed = JSON.parse(params.get("specs") ?? "{}");
    if (params.get("categoryId") && parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      specs = Object.fromEntries(
        Object.entries(parsed).filter(
          ([, value]) => value && typeof value === "object" && !Array.isArray(value) && typeof value.op === "string",
        ),
      );
    }
  } catch {
    // ignore a broken link
  }

  return {
    ...initialCategoryFilters,
    brands: [...new Set(params.getAll("brandId").filter(Boolean))],
    minPrice: price("minPrice"),
    maxPrice: price("maxPrice"),
    specs,
  };
}

export function writeFilters(current, { brands, minPrice, maxPrice, specs }) {
  const next = new URLSearchParams(current); // keeps categoryId and q
  ["brandId", "minPrice", "maxPrice", "specs"].forEach((key) => next.delete(key));
  brands.forEach((id) => next.append("brandId", id));
  if (minPrice != null && minPrice !== "") next.set("minPrice", minPrice);
  if (maxPrice != null && maxPrice !== "") next.set("maxPrice", maxPrice);
  if (Object.keys(specs).length) next.set("specs", JSON.stringify(specs));
  return next;
}
