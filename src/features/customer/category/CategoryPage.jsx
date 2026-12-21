import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import useCategoryProducts from "./useCategory";
import useCategories from "./useCategories";
import ActiveFilterBar from "./ActiveFilterBar.jsx";
import BreadcrumbNav from "./BreadcrumbNav.jsx";
import CategoryFilters from "./CategoryFilters.jsx";
import CategoryHeading from "./CategoryHeading.jsx";
import CategoryPagination from "./CategoryPagination.jsx";
import CategoryProductGrid from "./CategoryProductGrid.jsx";
import { initialCategoryFilters } from "./categoryDefault";
import { brandOptions } from "./brandOptions";
import "../storefront/StorefrontPage.css";
import "./CategoryPage.css";

const formatVnd = (value) => new Intl.NumberFormat("vi-VN").format(value);

export default function CategoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryId = searchParams.get("categoryId") || undefined;
  const q = searchParams.get("q")?.trim() || undefined;
  function categoryParams(id) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (id) params.set("categoryId", id);
    return params;
  }

  // Reset filters, sorting and pagination for a new search or category.
  return <CategoryContent key={JSON.stringify([categoryId, q])} categoryId={categoryId} q={q}
    categoryParams={categoryParams} onCategoryChange={(id) => setSearchParams(categoryParams(id))} />;
}

function CategoryContent({ categoryId, q, categoryParams, onCategoryChange }) {
  const [filterDraft, setFilterDraft] = useState(initialCategoryFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialCategoryFilters);
  const [sortBy, setSortBy] = useState("popular");
  const [page, setPage] = useState(1);

  const { products, total, loading, error } = useCategoryProducts(categoryId, appliedFilters, sortBy, page, q);
  const categories = useCategories();
  const title = q ? `Kết quả tìm kiếm cho “${q}”`
    : categories.find((c) => c.id === categoryId)?.name ?? "Tất cả sản phẩm";

  const { minPrice, maxPrice } = appliedFilters;
  const hasPriceFilter = minPrice > initialCategoryFilters.minPrice || maxPrice < initialCategoryFilters.maxPrice;
  const priceLabel = maxPrice === initialCategoryFilters.maxPrice
    ? `Từ ${formatVnd(minPrice)}₫`
    : `${formatVnd(minPrice)}₫ - ${formatVnd(maxPrice)}₫`;
  const activeChips = [
    ...brandOptions.filter(({ value }) => appliedFilters.brands.includes(value)).map(({ value, label }) => ({
      key: `brand-${value}`,
      label,
      onRemove: () => removeValue("brands", value),
    })),
    ...(appliedFilters.minRam ? [{ key: "ram", label: `RAM: ${appliedFilters.minRam}GB trở lên`, onRemove: () => updateFilters({ minRam: 0 }) }] : []),
    ...(hasPriceFilter ? [{
      key: "price",
      label: `Giá: ${priceLabel}`,
      onRemove: () => updateFilters({
        minPrice: initialCategoryFilters.minPrice,
        maxPrice: initialCategoryFilters.maxPrice,
      }),
    }] : []),
    ...appliedFilters.uses.map((use) => ({ key: `use-${use}`, label: use, onRemove: () => removeValue("uses", use) })),
    ...appliedFilters.cpus.map((cpu) => ({ key: `cpu-${cpu}`, label: cpu, onRemove: () => removeValue("cpus", cpu) })),
    ...appliedFilters.screens.map((screen) => ({ key: `screen-${screen}`, label: screen, onRemove: () => removeValue("screens", screen) })),
  ];

  function updateFilters(patch) {
    setAppliedFilters((current) => ({ ...current, ...patch }));
    setFilterDraft((current) => ({ ...current, ...patch }));
    setPage(1);
  }

  function removeValue(key, value) {
    updateFilters({ [key]: appliedFilters[key].filter((item) => item !== value) });
  }

  function changeSort(value) {
    setSortBy(value);
    setPage(1);
  }

  function clearFilters() {
    setFilterDraft(initialCategoryFilters);
    setAppliedFilters(initialCategoryFilters);
    setPage(1);
  }

  function applyFilters() {
    setAppliedFilters({ ...filterDraft });
    setPage(1);
  }

  return (
    <div className="storefront category-page" data-node-id="299:403">
      <div className="category-page__container">
        <BreadcrumbNav categories={categories} categoryId={categoryId} categoryParams={categoryParams} />
        <CategoryHeading title={title} total={loading || error ? null : total} sortBy={sortBy} onSortChange={changeSort} />
        <ActiveFilterBar chips={activeChips} onClearAll={clearFilters} />
        <div className="category-page__layout" data-node-id="299:462">
          <CategoryFilters
            categories={categories}
            categoryId={categoryId}
            onCategoryChange={onCategoryChange}
            count={activeChips.length}
            filters={filterDraft}
            onChange={(key, value) => setFilterDraft((current) => ({ ...current, [key]: value }))}
            onApply={applyFilters}
          />
          <div className="category-page__catalog" data-node-id="299:594">
              {error ? (
                <div className="category-page__message category-page__message--error" role="alert">
                  <p>{q && error.status === 400
                    ? "Vui lòng kiểm tra bộ lọc và từ khóa tìm kiếm (tối đa 256 ký tự và 16 từ)."
                    : "Không thể tải sản phẩm. Vui lòng thử lại."}</p>
                </div>
              ) : loading ? (
                <div className="category-page__message">
                  <p>Đang tải sản phẩm…</p>
                </div>
              ) : products.length === 0 ? (
                <div className="category-page__message">
                  <p>{q ? `Không tìm thấy sản phẩm phù hợp với “${q}”.`
                    : "Không tìm thấy sản phẩm phù hợp. Hãy thử bỏ bớt bộ lọc."}</p>
                </div>
              ) : (
                <>
                  <CategoryProductGrid products={products}
                    sourceContext={q ? "SEARCH_RESULTS" : categoryId ? "CATEGORY_LIST" : "PRODUCT_LIST"} />
                  <CategoryPagination page={page} onPageChange={setPage} total={total} shown={products.length} />
                </>
              )}
            </div>
        </div>
      </div>
    </div>
  );
}
