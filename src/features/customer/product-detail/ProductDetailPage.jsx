import { Link, useParams } from "react-router-dom";
import "../storefront/StorefrontPage.css";
import "./ProductDetailPage.css";
import useProductDetail from "./useProductDetail.js";
import ProductHero from "./ProductHero.jsx";
import ProductDescription from "./ProductDescription.jsx";
import ProductReviews from "./ProductReviews.jsx";
import SimilarProducts from "./SimilarProducts.jsx";
import ShareProduct from "./ShareProduct.jsx";
import useTrackProductView from "../recently-viewed/useTrackProductView";
import Breadcrumb from "../../../components/Breadcrumb.jsx";
import { writeFilters } from "../category/filterParams";
import { initialCategoryFilters } from "../category/categoryDefault";

export default function ProductDetailPage() {
  const { id } = useParams();
  const { data, loading, notFound, error, sectionErrors, retry } = useProductDetail(id);
  useTrackProductView(data && !loading && !error && !notFound ? id : null);

  if (loading) {
    return <div className="storefront product-detail" data-node-id="299:1383">
      <div className="product-detail__container">
        <p className="product-detail__state" role="status">Đang tải sản phẩm…</p>
      </div>
    </div>;
  }

  if (notFound) {
    return <div className="storefront product-detail" data-node-id="299:1383">
      <div className="product-detail__container">
        <div className="product-detail__state" role="alert">
          <p>Không tìm thấy sản phẩm.</p>
          <Link to="/products">Quay lại danh sách sản phẩm</Link>
        </div>
      </div>
    </div>;
  }

  if (error || !data) {
    return <div className="storefront product-detail" data-node-id="299:1383">
      <div className="product-detail__container">
        <div className="product-detail__state" role="alert">
          <p>Không thể tải sản phẩm. Vui lòng thử lại.</p>
          <button type="button" onClick={retry}>Thử lại</button>
        </div>
      </div>
    </div>;
  }

  return (
    <div className="storefront product-detail" data-node-id="299:1383">
      <div className="product-detail__container">
        <Breadcrumb
          className="product-detail__breadcrumb"
          data-node-id="299:1408"
          items={[
            { label: "Sản phẩm", to: "/products" },
            ...(data.categoryName ? [{
              label: data.categoryName,
              to: data.categoryId ? `/products?categoryId=${encodeURIComponent(data.categoryId)}` : undefined,
            }] : []),
            ...(data.brandName ? [{
              label: data.brandName,
              to: data.brandId
                ? `/products?${writeFilters(
                    new URLSearchParams(data.categoryId ? { categoryId: data.categoryId } : {}),
                    { ...initialCategoryFilters, brands: [data.brandId] },
                  )}`
                : undefined,
            }] : []),
            { label: data.product.name },
          ]}
        />
        <ProductHero key={`hero-${id}`} product={data.product} brandName={data.brandName}>
          <div className="product-detail__tools">
            <ShareProduct key={id} productId={id} />
            <Link className="product-detail__compare" to={`/comparison?ids=${encodeURIComponent(id)}`}>
              So sánh sản phẩm
            </Link>
          </div>
        </ProductHero>
        <ProductDescription key={`description-${id}`} description={data.description} />
        <ProductReviews
          key={`reviews-${id}`}
          productId={id}
          reviews={data.reviews}
          summary={data.summary}
          distribution={data.distribution}
          totalReviews={data.reviewCount}
          sectionErrors={sectionErrors}
          onChanged={retry}
        />
        <SimilarProducts products={data.similarProducts} sectionErrors={sectionErrors} />
      </div>
    </div>
  );
}
