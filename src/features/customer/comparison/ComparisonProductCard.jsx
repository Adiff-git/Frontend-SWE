import ProductLink from "../products/ProductLink";

import "./ComparisonProductCard.css";
import ComparisonSpec from "./ComparisonSpec.jsx";

const currencyFormatter = new Intl.NumberFormat("vi-VN");

export default function ComparisonProductCard({ product, onRemove }) {
  return (
    <article className="comparison-product-card" data-node-id={product.nodeId}>
      {onRemove && (
        <button
          type="button"
          className="comparison-product-card__remove"
          aria-label={`Bỏ ${product.name} khỏi so sánh`}
          title="Bỏ khỏi so sánh"
          onClick={() => onRemove(product.id)}
        >
          ×
        </button>
      )}
      <img
        className="comparison-product-card__image"
        src={product.image}
        alt={product.name}
        data-node-id={product.imageNodeId}
      />
      <h2 className="comparison-product-card__name" title={product.name} data-node-id={product.nameNodeId}>
        {product.name}
      </h2>
      <p className="comparison-product-card__price" data-node-id={product.priceNodeId}>
        {currencyFormatter.format(product.price)} đ
      </p>
      <div className="comparison-product-card__specs">
        {product.specs.map((spec) => (
          <ComparisonSpec key={spec.nodeId} {...spec} />
        ))}
        <div className="comparison-product-card__availability" data-node-id={product.availabilityNodeId}>
          <span className={product.available ? "comparison-product-card__status comparison-product-card__status--available" : "comparison-product-card__status"}>
            {product.availability}
          </span>
        </div>
      </div>
      <ProductLink
        className="comparison-product-card__action"
        productId={product.id}
        data-node-id={product.actionNodeId}
      >
        Xem chi tiết
      </ProductLink>
    </article>
  );
}
