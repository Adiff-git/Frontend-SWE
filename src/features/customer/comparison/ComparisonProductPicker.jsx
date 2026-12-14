import "./ComparisonProductPicker.css";

const formatVnd = (value) => `${new Intl.NumberFormat("vi-VN").format(value)}₫`;

export default function ComparisonProductPicker({ products, selectedIds, maxSelected, onToggle }) {
  const full = selectedIds.length >= maxSelected;

  return (
    <div className="comparison-picker" aria-live="polite">
      {products.map((product) => {
        const selected = selectedIds.includes(product.id);
        return (
          <article key={product.id} className="comparison-picker__card">
            {product.image && (
              <img className="comparison-picker__image" src={product.image} alt={product.name} loading="lazy" />
            )}
            <h3 className="comparison-picker__name">{product.name}</h3>
            <p className="comparison-picker__price">
              {product.price !== null ? formatVnd(product.price) : "Liên hệ"}
              {product.oldPrice && <s className="comparison-picker__old-price">{formatVnd(product.oldPrice)}</s>}
            </p>
            {!product.inStock && <span className="comparison-picker__stock">Hết hàng</span>}
            <button
              type="button"
              className="comparison-picker__button"
              aria-pressed={selected}
              disabled={!selected && full}
              onClick={() => onToggle(product.id)}
            >
              {selected ? "Bỏ chọn" : "Thêm vào so sánh"}
            </button>
          </article>
        );
      })}
      {products.length === 0 && (
        <p className="comparison-picker__empty">Không có sản phẩm nào khác trong danh mục này.</p>
      )}
    </div>
  );
}