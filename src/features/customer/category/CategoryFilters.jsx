import { IconArrowDown, IconFilter } from "@tabler/icons-react";
import FilterCheckGroup from "./FilterCheckGroup.jsx";
import PriceRangeFilter from "./PriceRangeFilter.jsx";
import SpecificationFilter from "./SpecificationFilter.jsx";
import "./CategoryFilters.css";

export default function CategoryFilters({ categoryQuery, categoryId, metadata, onCategoryChange, count, filters, onChange, onApply }) {
  const categories = categoryQuery.data ?? [];
  const { brands = [], specifications = [], priceRange } = metadata.data ?? {};
  const atLimit = Object.keys(filters.specs).length >= 8;

  function changeSpec(key, predicate) {
    const specs = { ...filters.specs };
    if (predicate) specs[key] = predicate;
    else delete specs[key];
    onChange("specs", specs);
  }

  const nameById = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const labelOf = (c) => (c.parentCategoryId ? `${nameById[c.parentCategoryId]} › ${c.name}` : c.name);
  const sorted = [...categories].sort((a, b) => labelOf(a).localeCompare(labelOf(b), "vi"));

  return (
    <form onSubmit={event => { event.preventDefault(); onApply(); }} className="category-filter-panel" data-node-id="299:463" aria-label="Bộ lọc thông số">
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
      {categoryQuery.isError && <button type="button" onClick={() => categoryQuery.refetch()}>Tải lại danh mục</button>}
      {metadata.isPending && <p role="status">Đang tải bộ lọc…</p>}
      {metadata.isError && <button type="button" onClick={() => metadata.refetch()}>Tải lại bộ lọc</button>}
      {!metadata.isPending && <PriceRangeFilter filters={filters} priceRange={priceRange} onChange={onChange} />}
      {brands.length > 0 && <FilterCheckGroup
        title="Thương hiệu"
        filterKey="brands"
        items={brands.map(({ id, name }) => ({ value: id, label: name }))}
        selected={filters.brands}
        limit={20}
        onChange={onChange}
      />}
      {atLimit && <small>Chọn tối đa 8 thông số.</small>}
      {specifications.map(spec => (
        <SpecificationFilter key={spec.key} spec={spec} predicate={filters.specs[spec.key]}
          disabled={atLimit && !filters.specs[spec.key]} onChange={value => changeSpec(spec.key, value)} />
      ))}
      <button className="category-filter-panel__apply" type="submit"><IconArrowDown size={16} />Áp dụng bộ lọc</button>
    </form>
  );
}
