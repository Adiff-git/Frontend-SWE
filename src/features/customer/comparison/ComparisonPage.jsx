import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import "../storefront/StorefrontPage.css";
import "./ComparisonPage.css";
import Breadcrumb from "../../../components/Breadcrumb.jsx";
import ComparisonProductCard from "./ComparisonProductCard.jsx";
import ComparisonProductPicker from "./ComparisonProductPicker.jsx";
import ComparisonPickerFilters from "./ComparisonPickerFilters.jsx";
import useComparison from "./useComparison.js";
import useComparisonCandidates from "./useComparisonCandidates.js";
import useComparisonCategories from "./useComparisonCategories.js";
import useDebounce from "../../../hooks/useDebounce.js";
import { MAX_COMPARE, MIN_COMPARE, parseComparisonIds } from "./comparisonMapper.js";

const PAGE_SIZE = 12;

export default function ComparisonPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawIds = searchParams.get("ids");
  const ids = useMemo(() => parseComparisonIds(rawIds), [rawIds]);
  const { products, loading, error, reload } = useComparison(ids);

  const [chosenCategoryId, setChosenCategoryId] = useState(null);
  const [search, setSearch] = useState("");
  const [size, setSize] = useState(PAGE_SIZE);
  const debouncedSearch = useDebounce(search, 400);

  const categories = useComparisonCategories();
  const picker = useComparisonCandidates({
    ids,
    knownCategoryId: products[0]?.categoryId,
    chosenCategoryId,
    query: debouncedSearch,
    size,
  });

  function toggleProduct(id) {
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(0, MAX_COMPARE);
    setSearchParams(next.length ? { ids: next.join(",") } : {}, { replace: true });
  }

  function changeCategory(id) {
    setChosenCategoryId(id);
    setSize(PAGE_SIZE);
  }

  function changeSearch(text) {
    setSearch(text);
    setSize(PAGE_SIZE);
  }

  return (
    <main className="storefront comparison-page" data-node-id="385:5675">
      <div className="comparison-page__content">
        <Breadcrumb
          data-node-id="385:5676"
          items={[
            { label: "Sản phẩm", to: "/products" },
            { label: "So sánh sản phẩm" },
          ]}
        />
        <header className="comparison-page__heading">
          <h1 className="comparison-page__title" data-node-id="385:5684">So sánh sản phẩm</h1>
          <p className="comparison-page__description" data-node-id="385:5702">
            Chọn từ {MIN_COMPARE} đến {MAX_COMPARE} sản phẩm cùng danh mục để so sánh thông số.
          </p>
        </header>

        {ids.length === 1 && !loading && (
          <p className="comparison-page__status">
            Đã chọn 1/{MAX_COMPARE} sản phẩm — chọn thêm ít nhất 1 sản phẩm cùng danh mục.
          </p>
        )}

        {loading && <p className="comparison-page__status" role="status">Đang tải sản phẩm...</p>}

        {error && (
          <p className="comparison-page__status" role="alert">
            {error.status === 404 || error.status === 400
              ? "Không thể so sánh các sản phẩm đã chọn (có sản phẩm không còn khả dụng hoặc khác danh mục)."
              : "Không thể tải dữ liệu so sánh."}{" "}
            <button type="button" onClick={reload}>Thử lại</button>
          </p>
        )}

        {products.length > 0 && (
          <section
            className="comparison-page__products"
            aria-label={`Bảng so sánh ${products.length} sản phẩm`}
            data-node-id="385:5703"
          >
            {products.map((product) => (
              <ComparisonProductCard key={product.id} product={product} onRemove={toggleProduct} />
            ))}
          </section>
        )}

        <section className="comparison-page__picker" aria-label="Chọn sản phẩm để so sánh">
          <h2 className="comparison-page__picker-title">Thêm sản phẩm để so sánh</h2>

          <ComparisonPickerFilters
            categories={categories.categories}
            categoryId={picker.categoryId}
            categoryLocked={Boolean(picker.lockedCategoryId)}
            onCategoryChange={changeCategory}
            query={search}
            onQueryChange={changeSearch}
          />

          {!picker.hasFilter && (
            <p className="comparison-page__status">Chọn danh mục hoặc nhập từ khóa để tìm sản phẩm.</p>
          )}
          {picker.loading && <p className="comparison-page__status" role="status">Đang tải danh sách...</p>}
          {picker.error && <p className="comparison-page__status" role="alert">Không thể tải danh sách sản phẩm.</p>}

          {picker.hasFilter && !picker.loading && !picker.error && (
            <>
              <ComparisonProductPicker
                products={picker.candidates}
                selectedIds={ids}
                maxSelected={MAX_COMPARE}
                onToggle={toggleProduct}
              />
              {picker.hasMore && (
                <button type="button" onClick={() => setSize((s) => Math.min(s + PAGE_SIZE, 100))}>
                  Xem thêm
                </button>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}