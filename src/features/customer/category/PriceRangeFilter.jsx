import { useId, useState } from "react";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import PriceInput from "./PriceInput";
import "./PriceRangeFilter.css";

const formatVnd = (value) => new Intl.NumberFormat("vi-VN").format(value);

export default function PriceRangeFilter({ filters, priceRange, onChange }) {
  const MIN_PRICE = priceRange?.min ?? 0;
  const MAX_PRICE = priceRange?.max ?? 100000000;
  const min = filters.minPrice ?? MIN_PRICE;
  const max = filters.maxPrice ?? MAX_PRICE;
  const unlimited = priceRange?.max == null && filters.maxPrice == null;
  const titleId = useId();
  const [isCustomOpen, setIsCustomOpen] = useState(false);

  // Shared by the sliders and the typed inputs, so both follow the same rules:
  // MIN_PRICE <= minPrice <= maxPrice <= MAX_PRICE
  function changeMin(value) {
    const next = Math.min(Math.max(Number(value), MIN_PRICE), max);
    onChange("minPrice", next === MIN_PRICE ? null : next);
  }

  function changeMax(value) {
    const next = Math.max(Math.min(Number(value), MAX_PRICE), min);
    onChange("maxPrice", next === MAX_PRICE ? null : next);
  }

  return (
    <div className="category-price-filter" role="group" aria-labelledby={titleId}>
      <div className="category-price-filter__header">
        <h3 id={titleId} className="category-price-filter__title">Khoảng giá</h3>
        <button
          className="category-price-filter__custom"
          type="button"
          aria-expanded={isCustomOpen}
          onClick={() => setIsCustomOpen((open) => !open)}
        >
          Tùy biến {isCustomOpen ? <IconChevronUp size={13} /> : <IconChevronDown size={13} />}
        </button>
      </div>

      <div className="category-price-filter__ranges">
        <label>
          <span>TỪ</span>
          {isCustomOpen ? (
            <PriceInput
              label="Nhập giá thấp nhất"
              value={min}
              emptyValue={MIN_PRICE}
              onCommit={changeMin}
            />
          ) : (
            <strong>{formatVnd(min)}₫</strong>
          )}
          <input
            aria-label="Giá thấp nhất"
            type="range"
            min={MIN_PRICE}
            max={MAX_PRICE}
            step={1}
            value={min}
            onChange={(event) => changeMin(event.target.value)}
          />
        </label>
        <label>
          <span>ĐẾN</span>
          {isCustomOpen ? (
            <PriceInput
              label="Nhập giá cao nhất"
              value={max}
              emptyValue={MAX_PRICE}
              placeholder={priceRange?.max == null ? "Không giới hạn" : formatVnd(MAX_PRICE)}
              isUnlimited={unlimited}
              onCommit={changeMax}
            />
          ) : (
            <strong>{unlimited ? "Không giới hạn" : `${formatVnd(max)}₫`}</strong>
          )}
          <input
            aria-label="Giá cao nhất"
            type="range"
            min={MIN_PRICE}
            max={MAX_PRICE}
            step={1}
            value={max}
            onChange={(event) => changeMax(event.target.value)}
          />
        </label>
      </div>

      <div className="category-price-filter__endpoints">
        <span>{formatVnd(MIN_PRICE)}₫</span>
        <span>{priceRange?.max == null ? "Không giới hạn" : formatVnd(MAX_PRICE) + "₫"}</span>
      </div>
    </div>
  );
}