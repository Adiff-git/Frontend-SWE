import { IconChevronRight, IconCategory } from "@tabler/icons-react";
import { categoryIcons } from "./categoryOptions";
import "./CategorySection.css";

export default function CategorySection({ categories, activeCategory, onSelectCategory, onShowAll }) {
  return (
    <section className="categories" data-node-id="3:9262" aria-labelledby="categories-title">
      <div className="section-topline">
        <h2 id="categories-title" className="section-topline__title">Danh mục công nghệ</h2>
        <button className="text-link" onClick={onShowAll}>Xem tất cả sản phẩm <IconChevronRight size={15} /></button>
      </div>
      <div className="categories__grid">
        {categories.map((category) => {
          const CategoryIcon = categoryIcons.get(category.name.trim().toLowerCase()) ?? IconCategory;
          return (
            <button
              className={`category-tile${activeCategory === category.id ? " category-tile--active" : ""}`}
              key={category.id}
              onClick={() => onSelectCategory(category.id)}
              aria-pressed={activeCategory === category.id}
            >
              <span className="category-tile__icon"><CategoryIcon size={23} stroke={1.7} /></span>
              <strong>{category.name}</strong>
            </button>
          );
        })}
      </div>
    </section>
  );
}
