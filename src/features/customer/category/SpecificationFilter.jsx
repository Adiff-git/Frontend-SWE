import { bounds, rangePredicate, specLabel } from "./specifications";

export default function SpecificationFilter({ spec, predicate, disabled, onChange }) {
  const { key, type, operators, values, unit, minValue, maxValue } = spec;
  const label = specLabel(key);

  if (type === "text" && operators.includes("eq") && values?.length) {
    const options = new Map();
    for (const value of values) {
      const normalized = value.toLowerCase();
      if (!options.has(normalized)) options.set(normalized, value);
    }
    return (
      <label className="category-filter-panel__category">
        {label}
        <select disabled={disabled} value={predicate?.value ?? ""} onChange={event => {
          const value = event.target.value;
          onChange(value ? { op: "eq", value } : null);
        }}>
          <option value="">Tất cả</option>
          {[...options.values()].map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
    );
  }

  if (type !== "quantity" || !["gte", "lte", "between"].every(op => operators.includes(op))) return null;
  const range = bounds(predicate);
  function change(bound, input) {
    const value = input.value === "" ? undefined : input.valueAsNumber;
    onChange(rangePredicate({ ...range, [bound]: value }, unit));
  }

  return (
    <fieldset className="category-spec-range" disabled={disabled}>
      <legend>{label}{unit && " (" + unit + ")"}</legend>
      <label>Từ
        <input type="number" step="any" aria-label={label + " tối thiểu"}
          min={minValue} max={range.max ?? maxValue} placeholder={minValue}
          value={range.min ?? ""} onChange={e => change("min", e.target)} />
      </label>
      <label>Đến
        <input type="number" step="any" aria-label={label + " tối đa"}
          min={range.min ?? minValue} max={maxValue} placeholder={maxValue}
          value={range.max ?? ""} onChange={e => change("max", e.target)} />
      </label>
    </fieldset>
  );
}
