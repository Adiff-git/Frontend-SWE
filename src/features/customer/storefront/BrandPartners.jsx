import "./BrandPartners.css";

export default function BrandPartners({ brands, onSelect }) {
  if (!brands.length) return null;
  return (
    <section className="partners" aria-label="Thương hiệu sản phẩm">
      <p className="partners__heading">KHÁM PHÁ THEO THƯƠNG HIỆU</p>
      <div className="partners__list">
        {brands.map(brand => (
          <button className="partner" key={brand.id} onClick={() => onSelect(brand.id)}>
            <strong>{brand.name}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}
