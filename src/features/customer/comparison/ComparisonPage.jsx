import "../storefront/StorefrontPage.css";
import "./ComparisonPage.css";
import comparisonProducts from "../../../mocks/comparison.js";
import ComparisonBreadcrumb from "./ComparisonBreadcrumb.jsx";
import ComparisonProductCard from "./ComparisonProductCard.jsx";

export default function ComparisonPage() {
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
        <section className="comparison-page__products" aria-label="Bảng so sánh 3 sản phẩm" data-node-id="385:5703">
          {comparisonProducts.map((product) => (
            <ComparisonProductCard key={product.id} product={product} />
          ))}
        </section>
      </div>
    </main>
  );
}
