import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import useCategories from './useCategories';
import grid from '../../../assets/auth/grid.svg';

export default function CategoryMenu() {
  const location = useLocation();
  const { data: categories = [] } = useCategories();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  // Close the menu when the URL changes (including back/forward).
  const [prevKey, setPrevKey] = useState(location.key);
  if (prevKey !== location.key) {
    setPrevKey(location.key);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // Parents first, each followed by its sub-categories.
  function renderLevel(parentId, depth) {
    return categories
      .filter((category) => (category.parentCategoryId ?? null) === parentId)
      .flatMap((category) => [
        <Link
          key={category.id}
          to={`/products?categoryId=${encodeURIComponent(category.id)}`}
          className="header__dropdown-item"
          style={{ paddingLeft: `calc(var(--space-16) * ${depth + 1})` }}
          onClick={() => setOpen(false)}
        >
          {category.name}
        </Link>,
        ...renderLevel(category.id, depth + 1),
      ]);
  }

  return (
    <div className="category-menu" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className="header__category"
        aria-expanded={open}
        aria-controls="header-category-menu"
        aria-label="Danh mục"
        onClick={() => setOpen((previous) => !previous)}
      >
        <img src={grid} alt="" width="18" height="18" />
        <span>Danh mục</span>
      </button>

      {open && (
        <div id="header-category-menu" className="header__dropdown category-menu__list">
          <Link to="/products" className="header__dropdown-item" onClick={() => setOpen(false)}>
            Tất cả sản phẩm
          </Link>
          <div className="header__dropdown-divider" />
          {renderLevel(null, 0)}
        </div>
      )}
    </div>
  );
}