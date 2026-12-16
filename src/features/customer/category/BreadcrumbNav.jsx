import { Fragment } from "react";
import { Link } from "react-router-dom";
import { IconChevronRight, IconHome } from "@tabler/icons-react";
import "./BreadcrumbNav.css";

export default function BreadcrumbNav({ categories, categoryId, categoryParams }) {
  // Start at the selected category and walk up through its parents
  const trail = [];
  let current = categories.find((c) => c.id === categoryId);
  while (current) {
    trail.unshift(current);
    const parentId = current.parentCategoryId;
    current = categories.find((c) => c.id === parentId);
  }

  return (
    <nav className="category-breadcrumb" data-node-id="299:405" aria-label="Đường dẫn">
      <Link to="/" className="category-breadcrumb__current"><IconHome size={13} />Trang chủ</Link>
      {!categoryId && (
        <>
          <IconChevronRight className="category-breadcrumb__separator" size={12} />
          <span>Tất cả sản phẩm</span>
        </>
      )}
      {trail.map((c, index) => (
        <Fragment key={c.id}>
          <IconChevronRight className="category-breadcrumb__separator" size={12} />
          {index === trail.length - 1
            ? <span aria-current="page">{c.name}</span>
            : <Link to={`?${categoryParams(c.id)}`}>{c.name}</Link>}
        </Fragment>
      ))}
    </nav>
  );
}
