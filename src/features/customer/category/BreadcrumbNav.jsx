import Breadcrumb from "../../../components/Breadcrumb.jsx";

export default function BreadcrumbNav({ categories, categoryId, categoryParams }) {
  const trail = [];
  let current = categories.find((c) => c.id === categoryId);
  while (current) {
    trail.unshift(current);
    current = categories.find((c) => c.id === current.parentCategoryId);
  }

  const items = !categoryId
    ? [{ label: "Tất cả sản phẩm" }]
    : trail.map((c, index) => (
        index === trail.length - 1
          ? { label: c.name }
          : { label: c.name, to: `?${categoryParams(c.id)}` }
      ));

  return <Breadcrumb items={items} data-node-id="299:405" />;
}
