const labels = {
  battery_capacity_mah: "Dung lượng pin",
  cpu_family: "Dòng CPU",
  cpu_model: "Mẫu CPU",
  display_diagonal: "Màn hình",
  display_resolution: "Độ phân giải",
  gpu_model: "Card đồ họa",
  installed_storage_gb: "Dung lượng lưu trữ",
  intended_usage: "Nhu cầu sử dụng",
  internal_storage: "Bộ nhớ trong",
  operating_system: "Hệ điều hành",
  physical_ram: "RAM",
};

export function specLabel(key) {
  return labels[key] ?? key.replaceAll("_", " ");
}

export function describeSpec({ op, min, max, value, unit }) {
  const prefix = op === "gte" ? "≥ " : op === "lte" ? "≤ " : "";
  const range = op === "between" ? min + "–" + max : prefix + value;
  return unit ? range + " " + unit : range;
}

export function bounds(predicate) {
  if (!predicate) return {};
  if (predicate.op === "between") return predicate;
  return predicate.op === "gte" ? { min: predicate.value } : { max: predicate.value };
}

export function rangePredicate({ min, max }, unit) {
  if (min != null && max != null) return { op: "between", min, max, unit };
  if (min != null) return { op: "gte", value: min, unit };
  if (max != null) return { op: "lte", value: max, unit };
  return null;
}
