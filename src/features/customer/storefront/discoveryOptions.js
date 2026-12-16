import { laptopId, smartphoneId, tabletId } from "./categoryOptions";

export function discoveryOptions(categories) {
  const preferred = [laptopId, smartphoneId, tabletId];
  const ordered = [
    ...preferred.map(id => categories.find(category => category.id === id)).filter(Boolean),
    ...categories.filter(category => !preferred.includes(category.id)),
  ];
  return ordered.slice(0, 3).map(({ id, name }) => ({
    id,
    label: name + " · Giá từ thấp đến cao",
    filters: { categoryId: id, sort: "price-asc" },
  }));
}
