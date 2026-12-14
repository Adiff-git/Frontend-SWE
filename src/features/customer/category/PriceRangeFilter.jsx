import { useId, useState } from "react";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { initialCategoryFilters } from "./categoryDefault";
import PriceInput from "./PriceInput";
import "./PriceRangeFilter.css";

const { minPrice: MIN_PRICE, maxPrice: MAX_PRICE } = initialCategoryFilters;
const STEP = 5000000;

const formatVnd = (value) => new Intl.NumberFormat("vi-VN").format(value);

export default function PriceRangeFilter({ filters, onChange }) {
  const titleId = useId();
  const [isCustomOpen, setIsCustomOpen] = useState(false);

  // Shared by the sliders and the typed inputs, so both follow the same rules:
  // MIN_PRICE <= minPrice <= maxPrice <= MAX_PRICE
  function changeMin(value) {
    onChange("minPrice", Math.min(Math.max(Number(value), MIN_PRICE), filters.maxPrice));
  }

  function changeMax(value) {
    onChange("maxPrice", Math.max(Math.min(Number(value), MAX_PRICE), filters.minPrice));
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
              value={filters.minPrice}
              emptyValue={MIN_PRICE}
              onCommit={changeMin}
            />
          ) : (
            <strong>{formatVnd(filters.minPrice)}₫</strong>
          )}
          <input
            aria-label="Giá thấp nhất"
            type="range"
            min={MIN_PRICE}
            max={MAX_PRICE}
            step={STEP}
            value={filters.minPrice}
            onChange={(event) => changeMin(event.target.value)}
          />
        </label>
        <label>
          <span>ĐẾN</span>
          {isCustomOpen ? (
            <PriceInput
              label="Nhập giá cao nhất"
              value={filters.maxPrice}
              emptyValue={MAX_PRICE}
              placeholder="Không giới hạn"
              isUnlimited={filters.maxPrice === MAX_PRICE}
              onCommit={changeMax}
            />
          ) : (
            <strong>{filters.maxPrice === MAX_PRICE ? "Không giới hạn" : `${formatVnd(filters.maxPrice)}₫`}</strong>
          )}
          <input
            aria-label="Giá cao nhất"
            type="range"
            min={MIN_PRICE}
            max={MAX_PRICE}
            step={STEP}
            value={filters.maxPrice}
            onChange={(event) => changeMax(event.target.value)}
          />
        </label>
      </div>

      <div className="category-price-filter__endpoints">
        <span>{formatVnd(MIN_PRICE)}₫</span>
        <span>Không giới hạn</span>
      </div>
    </div>
  );
}