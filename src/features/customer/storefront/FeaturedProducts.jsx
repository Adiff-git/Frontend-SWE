import { IconFilter, IconSearch } from "@tabler/icons-react";
import ProductCard from "../products/ProductCard.jsx";
import "./FeaturedProducts.css";

export default function FeaturedProducts({ loading, error, onRetry, personalized, browsing, onReset,
  brands, brandId, onBrandChange, page, totalPages, onPageChange, addedProducts, addingProductId, onAddToCart, onSearchChange, products, search }) {
  return (
    <section className="featured" id="featured-products" data-node-id="3:9334" aria-labelledby="featured-title">
      <div className="featured__heading">
        <div>
          <span className="section-kicker"><span />CHẠM TECH</span>
          <h2 className="featured__title" id="featured-title">{browsing ? "Danh sách sản phẩm" : personalized ? "Gợi ý dành cho bạn" : "Sản phẩm gợi ý"}</h2>
        </div>
        <div className="featured__controls">
          <label className="storefront-search">
            <IconSearch size={17} />
            <input maxLength={256} value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Tìm sản phẩm" aria-label="Tìm sản phẩm" />
          </label>
          {(brands.length > 0 || brandId) && (
            <label className="storefront-search">
              <IconFilter size={17} />
              <select aria-label="Thương hiệu" value={brandId ?? ""} onChange={event => onBrandChange(event.target.value)}>
                <option value="">Mọi thương hiệu</option>
                {brands.map(brand => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
              </select>
            </label>
          )}
          {browsing && <button className="text-link" onClick={onReset}>Về gợi ý</button>}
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
          <p className="featured__empty" role="status">Đang tải sản phẩm…</p>
        ) : error ? (
          <div className="featured__empty" role="alert">
            <p>Không thể tải sản phẩm.</p>
            <button type="button" className="storefront-button storefront-button--primary" onClick={onRetry}>Thử lại</button>
          </div>
        ) : products.length === 0 && (
          <p className="featured__empty">
            {browsing ? "Không có sản phẩm phù hợp với bộ lọc hiện tại." : "Hiện chưa có sản phẩm gợi ý."}
          </p>
        )}
      </div>
      {totalPages > 1 && (
        <nav className="featured__pages" aria-label="Trang sản phẩm">
          <button className="text-link" disabled={!page} onClick={() => onPageChange(page - 1)}>Trang trước</button>
          <span>{page + 1} / {totalPages}</span>
          <button className="text-link" disabled={page + 1 >= totalPages} onClick={() => onPageChange(page + 1)}>Trang sau</button>
        </nav>
      )}
    </section>
  );
}
