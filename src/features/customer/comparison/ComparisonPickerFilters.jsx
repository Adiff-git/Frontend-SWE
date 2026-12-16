import "./ComparisonPickerFilters.css";

export default function ComparisonPickerFilters({
  categories,
  categoryId,
  categoryLocked,
  onCategoryChange,
  query,
  onQueryChange,
}) {
  return (
    <div className="comparison-filters">
      <label className="comparison-filters__field">
        <span className="comparison-filters__label">Danh mục</span>
        <select
          className="comparison-filters__control"
          value={categoryId ?? ""}
          disabled={categoryLocked}
          onChange={(e) => onCategoryChange(e.target.value || null)}
        >
          <option value="">Chọn danh mục</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        {categoryLocked && (
          <small className="comparison-filters__hint">
            Chỉ so sánh được các sản phẩm cùng danh mục. Bỏ chọn hết để đổi danh mục.
          </small>
        )}
      </label>

      <label className="comparison-filters__field comparison-filters__field--grow">
        <span className="comparison-filters__label">Tìm kiếm</span>
        <input
          className="comparison-filters__control"
          type="search"
          value={query}
          maxLength={256}
          placeholder="Nhập tên sản phẩm..."
          onChange={(e) => onQueryChange(e.target.value)}
        />
      </label>
    </div>
  );
}