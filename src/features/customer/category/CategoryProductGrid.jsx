import useAddToCart from "../cart/useAddToCart.js";
import ProductCard from "../products/ProductCard.jsx";
import "./CategoryProductGrid.css";

const formatVnd = (value) => value == null ? null : `${new Intl.NumberFormat("vi-VN").format(value)}₫`;

export default function CategoryProductGrid({ products, sourceContext }) {
  const { addToCart, addedProducts, addingProductId, message } = useAddToCart();

  return (
    <div className="category-product-grid" aria-live="polite">
      {message && <p className="category-product-grid__message" role="status">{message}</p>}
      {products.map((product) => (
        <ProductCard
          key={product.id}
          sourceContext={sourceContext}
          product={{ ...product, price: formatVnd(product.price), oldPrice: product.oldPrice ? formatVnd(product.oldPrice) : null, colors: [], colorName: "" }}
          added={addedProducts.includes(product.id)}
          adding={addingProductId === product.id}
          onAddToCart={addToCart}
        />
      ))}
      {products.length === 0 && <p className="category-product-grid__empty">Không tìm thấy sản phẩm phù hợp với bộ lọc này.</p>}
    </div>
  );
}
