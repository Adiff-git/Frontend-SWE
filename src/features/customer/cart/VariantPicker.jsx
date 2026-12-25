import './VariantPicker.css';

function formatVariantPrice(variant) {
  if (variant.priceDisplay) return variant.priceDisplay;
  if (variant.price == null || variant.price === '') return '';
  const amount = Number(variant.price);
  return Number.isFinite(amount) ? `${amount.toLocaleString('vi-VN')}₫` : String(variant.price);
}

export default function VariantPicker({ item, variants = [], busy = false, onSelect }) {
  return (
    <div className="variant-picker" role="group" aria-label={`Chọn biến thể cho ${item.name}`}>
      {variants.length === 0 ? (
        <p>Đang tải các biến thể...</p>
      ) : (
        variants.map((variant) => (
          <button
            key={variant.variantId}
            type="button"
            className="variant-picker__option"
            disabled={busy || variant.variantId === item.variantId}
            aria-pressed={variant.variantId === item.variantId}
            onClick={() => onSelect?.(variant.variantId)}
          >
            <strong>{variant.storage}</strong>
            <span>{formatVariantPrice(variant)}</span>
          </button>
        ))
      )}
    </div>
  );
}
