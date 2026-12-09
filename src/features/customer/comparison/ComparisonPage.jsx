import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "../storefront/StorefrontPage.css";
import "./ComparisonPage.css";
import ComparisonBreadcrumb from "./ComparisonBreadcrumb.jsx";
import ComparisonProductCard from "./ComparisonProductCard.jsx";
import ComparisonProductPicker from "./ComparisonProductPicker.jsx";
import useComparison from "./useComparison.js";
import useComparisonCandidates from "./useComparisonCandidates.js";
import { MAX_COMPARE, MIN_COMPARE, parseComparisonIds } from "./comparisonMapper.js";

export default function ComparisonPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawIds = searchParams.get("ids");
  const ids = useMemo(() => parseComparisonIds(rawIds), [rawIds]);
  const { products, loading, error, reload } = useComparison(ids);
  const picker = useComparisonCandidates({ ids, knownCategoryId: products[0]?.categoryId });
  //const picker = { categoryId: null, candidates: [], loading: false, error: null };

  function toggleProduct(id) {
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(0, MAX_COMPARE);
    setSearchParams(next.length ? { ids: next.join(",") } : {}, { replace: true });
  }

  return (
    <main className="storefront comparison-page" data-node-id="385:5675">
      <div className="comparison-page__content">
        <ComparisonBreadcrumb />
        <header className="comparison-page__heading">
          <h1 className="comparison-page__title" data-node-id="385:5684">So sánh sản phẩm</h1>
          <p className="comparison-page__description" data-node-id="385:5702">
            Chọn chiếc laptop phù hợp với nhu cầu của bạn. So sánh tối đa 3 sản phẩm.
          </p>
        </header>

        {ids.length < MIN_COMPARE && (
          <p className="comparison-page__status">
            Hãy chọn ít nhất {MIN_COMPARE} sản phẩm cùng danh mục để so sánh.
            {ids.length === 0 && <> <Link to="/products">Xem danh sách sản phẩm</Link></>}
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
              <ComparisonProductCard key={product.id} product={product} />
            ))}
          </section>
        )}

        {picker.categoryId && (
          <section className="comparison-page__picker" aria-label="Chọn sản phẩm để so sánh">
            <h2 className="comparison-page__picker-title">Thêm sản phẩm để so sánh</h2>
            {picker.loading && <p className="comparison-page__status" role="status">Đang tải danh sách...</p>}
            {picker.error && <p className="comparison-page__status" role="alert">Không thể tải danh sách sản phẩm.</p>}
            {!picker.loading && !picker.error && (
              <ComparisonProductPicker
                products={picker.candidates}
                selectedIds={ids}
                maxSelected={MAX_COMPARE}
                onToggle={toggleProduct}
              />
              //<p>{picker.candidates.length}</p>
            )}
          </section>
        )}
      </div>
    </main>
  );
}