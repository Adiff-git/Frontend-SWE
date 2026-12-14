import { IconArrowDown, IconDeviceLaptop, IconFilter } from "@tabler/icons-react";
import FilterToggleGroup from "./FilterToggleGroup.jsx";
import FilterCheckGroup from "./FilterCheckGroup.jsx";
import { brandOptions } from "./brandOptions";
import PriceRangeFilter from "./PriceRangeFilter.jsx";
import { SCREEN_RANGES } from "./categoryApi";
import "./CategoryFilters.css";

// The API has no "filter options" endpoint, so these are fixed here
const RAM_OPTIONS = [8, 16, 32];

function getFamily(categories, categoryId) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  let category = byId.get(categoryId);
  while (category) {
    const name = category.name.trim().toLowerCase();
    if (name === "laptop" || name === "tablet") return name;
    byId.delete(category.id);
    category = byId.get(category.parentCategoryId);
  }
}

export default function CategoryFilters({ categories, categoryId, onCategoryChange, count, filters, onChange, onApply }) {
  const nameById = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const family = getFamily(categories, categoryId);
  const labelOf = (c) => (c.parentCategoryId ? `${nameById[c.parentCategoryId]} › ${c.name}` : c.name);
  const sorted = [...categories].sort((a, b) => labelOf(a).localeCompare(labelOf(b), "vi"));

  return (
    <aside className="category-filter-panel" data-node-id="299:463" aria-label="Bộ lọc thông số">
      <div className="category-filter-panel__heading">
        <span className="category-filter-panel__heading-icon"><IconFilter size={18} /></span>
        <h2>Bộ lọc thông số</h2>
        <span className="category-filter-panel__count">{count} áp dụng</span>
      </div>
      <label className="category-filter-panel__category">
        Danh mục
        <select value={categoryId ?? ""} onChange={(event) => onCategoryChange(event.target.value)}>
          <option value="">Tất cả sản phẩm</option>
          {sorted.map((c) => <option key={c.id} value={c.id}>{labelOf(c)}</option>)}
        </select>
      </label>
      <PriceRangeFilter filters={filters} onChange={onChange} />
      <FilterCheckGroup
        title="Thương hiệu"
        filterKey="brands"
        items={brandOptions}
        selected={filters.brands}
        onChange={onChange}
      />
      {family === "laptop" && (
          <FilterToggleGroup title="RAM tối thiểu" filterKey="minRam" items={RAM_OPTIONS.map((value) => `${value}GB`)} selected={[`${filters.minRam}GB`]} onChange={(key, value) => onChange(key, Number.parseInt(value, 10))} layout="ram" values={RAM_OPTIONS} selectedValue={filters.minRam} />
      )}
      {family && (
        <FilterToggleGroup title="Màn hình" filterKey="screens" items={Object.keys(SCREEN_RANGES[family])} selected={filters.screens} onChange={onChange} layout="screens" icon={<IconDeviceLaptop size={18} />} />
      )}
      <button className="category-filter-panel__apply" onClick={onApply}><IconArrowDown size={16} />Áp dụng bộ lọc</button>
    </aside>
  );
}
