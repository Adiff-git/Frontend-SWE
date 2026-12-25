import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Link } from 'react-router-dom';
import { readFilters, writeFilters } from "./filterParams";
import useCategoryProducts from "./useCategory";
import useCategories, { useCatalogFilters } from "./useCategories";
import ActiveFilterBar from "./ActiveFilterBar.jsx";
import BreadcrumbNav from "./BreadcrumbNav.jsx";
import CategoryFilters from "./CategoryFilters.jsx";
import CategoryHeading from "./CategoryHeading.jsx";
import CategoryPagination from "./CategoryPagination.jsx";
import CategoryProductGrid from "./CategoryProductGrid.jsx";
import { initialCategoryFilters } from "./categoryDefault";
import { specLabel, describeSpec } from "./specifications";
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
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.toString();
  const appliedFilters = useMemo(() => readFilters(new URLSearchParams(search)), [search]);
  const [filterDraft, setFilterDraft] = useState(appliedFilters);
  const [lastSearch, setLastSearch] = useState(search);
  const [sortBy, setSortBy] = useState("popular");
  const [page, setPage] = useState(1);

  if (search !== lastSearch) { // apply, remove, Back or Forward
    setLastSearch(search);
    setFilterDraft(appliedFilters);
    setPage(1);
  }

  const { products, total, loading, error } = useCategoryProducts(categoryId, appliedFilters, sortBy, page, q);
  const categoryQuery = useCategories();
  const categories = categoryQuery.data ?? [];
  const metadata = useCatalogFilters(categoryId);
  const { brands = [] } = metadata.data ?? {};
  const title = q ? `Kết quả tìm kiếm cho “${q}”`
    : categories.find((c) => c.id === categoryId)?.name ?? "Tất cả sản phẩm";

  const { minPrice, maxPrice } = appliedFilters;
  const priceLabel = [minPrice != null && 'Từ ' + formatVnd(minPrice) + '₫',
    maxPrice != null && 'đến ' + formatVnd(maxPrice) + '₫'].filter(Boolean).join(' ');
  const activeChips = [
    ...appliedFilters.brands.map(value => ({
      key: `brand-${value}`,
      label: brands.find(brand => brand.id === value)?.name ?? value,
      onRemove: () => removeValue("brands", value),
    })),
    ...(priceLabel ? [{
      key: "price",
      label: "Giá: " + priceLabel,
      onRemove: () => updateFilters({ minPrice: null, maxPrice: null }),
    }] : []),
    ...Object.entries(appliedFilters.specs).map(([key, predicate]) => ({
      key: "spec-" + key,
      label: specLabel(key) + ": " + describeSpec(predicate),
      onRemove: () => removeSpec(key),
    })),
  ];

  function commit(filters) {
    setFilterDraft(filters);
    setSearchParams(writeFilters(searchParams, filters));
    setPage(1);
  }

  function removeSpec(key) {
      const specs = { ...appliedFilters.specs };
      delete specs[key];
      commit({ ...appliedFilters, specs });
  }

  function updateFilters(patch) {
    commit({ ...appliedFilters, ...patch });
  }

  function removeValue(key, value) {
    updateFilters({ [key]: appliedFilters[key].filter((item) => item !== value) });
  }

  function changeSort(value) {
    setSortBy(value);
    setPage(1);
  }

  function clearFilters() {
    commit(initialCategoryFilters);
  }

  function applyFilters() {
    commit(filterDraft);
  }

  return (
    <div className="storefront category-page" data-node-id="299:403">
      <div className="category-page__container">
        <BreadcrumbNav categories={categories} categoryId={categoryId} categoryParams={categoryParams} />
        <CategoryHeading title={title} total={loading || error ? null : total} sortBy={sortBy} onSortChange={changeSort} />
        <ActiveFilterBar chips={activeChips} onClearAll={clearFilters} />
        <div className="category-page__layout" data-node-id="299:462">
          <CategoryFilters
            categoryQuery={categoryQuery}
            metadata={metadata}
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
                  <Link to="/products" className="product-listing__reset">
                      Xem tất cả sản phẩm
                  </Link>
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
