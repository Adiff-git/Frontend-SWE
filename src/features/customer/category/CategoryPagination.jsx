import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { PAGE_SIZE } from "./categoryApi";
import "./CategoryPagination.css";

export default function CategoryPagination({ page, onPageChange, total, shown }) {
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const first = (page - 1) * PAGE_SIZE + 1;

  // Show the first page, the last page and the neighbours of the current one
  const pages = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p);
    else if (pages.at(-1) !== "…") pages.push("…");
  }

  return (
    <nav className="category-pagination" aria-label="Phân trang">
      <p>Hiển thị {first}-{first + shown - 1} trên tổng số {total} sản phẩm</p>
      <div className="category-pagination__controls">
        <button aria-label="Trang trước" disabled={page === 1} onClick={() => onPageChange(page - 1)}><IconChevronLeft size={16} /></button>
        {pages.map((item, index) => item === "…"
          ? <span className="category-pagination__ellipsis" key={`ellipsis-${index}`}>…</span>
          : <button className={page === item ? "category-pagination__page--active" : ""} key={item} onClick={() => onPageChange(item)} aria-current={page === item ? "page" : undefined}>{item}</button>)}
        <button aria-label="Trang sau" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}><IconChevronRight size={16} /></button>
      </div>
    </nav>
  );
}