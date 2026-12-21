export function discoveryOptions(categories) {
  return categories.slice(0, 3).map(({ id, name }) => ({
    id,
    label: name + " · Giá từ thấp đến cao",
    filters: { categoryId: id, sort: "price-asc" },
  }));
}
