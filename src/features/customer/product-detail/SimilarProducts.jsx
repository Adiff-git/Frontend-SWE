import useAddToCart from "../cart/useAddToCart.js";
import ProductCard from "../products/ProductCard.jsx";
import "./SimilarProducts.css";

export default function SimilarProducts({ products = [], sectionErrors }) {
  const { addToCart, addedProducts, addingProductId, message } = useAddToCart();

  return <section className="product-similar" data-node-id="299:1840">
    <p className="product-detail__eyebrow">GỢI Ý CHO BẠN</p>
    <h2 className="product-detail__section-title">Sản phẩm tương tự</h2>
    {sectionErrors?.similar && <p className="product-reviews__intro" role="status">Không thể tải sản phẩm tương tự. Vui lòng thử lại sau.</p>}
    {message && <p className="product-reviews__intro" role="status">{message}</p>}
    <div className="product-similar__grid">
      {products.map((product) => (
        <ProductCard
          key={product.id}
          product={{ ...product, image: product.image ?? "" }}
          added={addedProducts.includes(product.id)}
          adding={addingProductId === product.id}
          onAddToCart={addToCart}
        />
      ))}
    </div>
  </section>;
}
