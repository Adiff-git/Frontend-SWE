import "./ComparisonBreadcrumb.css";

export default function ComparisonBreadcrumb() {
  return (
    <nav className="comparison-breadcrumb" aria-label="Breadcrumb" data-node-id="385:5676">
      <span className="comparison-breadcrumb__home" data-node-id="385:5677">
        <img src="/comparison/home.svg" alt="" />
        Trang chủ
      </span>
      <span className="comparison-breadcrumb__separator" data-node-id="385:5680">/</span>
      <span data-node-id="385:5681">Sản phẩm</span>
      <span className="comparison-breadcrumb__separator" data-node-id="385:5682">/</span>
      <span className="comparison-breadcrumb__current" aria-current="page" data-node-id="385:5683">
        So sánh sản phẩm
      </span>
    </nav>
  );
}
