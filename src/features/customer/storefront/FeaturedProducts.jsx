import { IconSearch } from "@tabler/icons-react";
import ProductCard from "../products/ProductCard.jsx";
import "./FeaturedProducts.css";

export default function FeaturedProducts({ loading, error, onRetry, personalized, hasRecommendations, addedProducts, addingProductId, onAddToCart, onSearchChange, products, search }) {
  return (
    <section className="featured" id="featured-products" data-node-id="3:9334" aria-labelledby="featured-title">
      <div className="featured__heading">
        <div>
          <span className="section-kicker"><span />CHẠM TECH</span>
          <h2 className="featured__title" id="featured-title">{personalized ? "Gợi ý dành cho bạn" : "Sản phẩm gợi ý"}</h2>
        </div>
        <div className="featured__controls">
          <label className="storefront-search">
            <IconSearch size={17} />
            <input value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Tìm sản phẩm" aria-label="Tìm sản phẩm" />
          </label>
        </div>
      </div>
      <div className="product-grid" aria-live="polite">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            added={addedProducts.includes(product.id)}
            adding={addingProductId === product.id}
            onAddToCart={onAddToCart}
            product={product}
          />
        ))}
        {loading ? (
          <p className="featured__empty" role="status">Đang tải gợi ý…</p>
        ) : error ? (
          <div className="featured__empty" role="alert">
            <p>Không thể tải sản phẩm gợi ý.</p>
            <button type="button" className="storefront-button storefront-button--primary" onClick={onRetry}>Thử lại</button>
          </div>
        ) : products.length === 0 && (
          <p className="featured__empty">
            {hasRecommendations ? "Không có sản phẩm phù hợp với bộ lọc hiện tại." : "Hiện chưa có sản phẩm gợi ý."}
          </p>
        )}
      </div>
    </section>
  );
}
