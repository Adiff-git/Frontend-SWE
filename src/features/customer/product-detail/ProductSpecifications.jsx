import "./ProductSpecifications.css";

export default function ProductSpecifications({ specifications = [] }) {
  return (
    <section className="product-specifications" aria-labelledby="specifications-title">
      <h2 className="product-detail__section-title" id="specifications-title">
        Thông số kỹ thuật
      </h2>
      {specifications.length ? (
        <dl>
          {specifications.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>Chưa có thông số kỹ thuật.</p>
      )}
    </section>
  );
}
