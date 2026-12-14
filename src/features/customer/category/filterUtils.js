export function toggleSelection(selected, value) {
  return selected.includes(value)
    ? selected.filter((item) => item !== value)
    : [...selected, value];
}
