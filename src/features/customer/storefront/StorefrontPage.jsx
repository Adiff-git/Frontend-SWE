import { useCatalogFilters } from "../category/useCategories";
import { storefrontCategories } from "./categoryOptions";
import { discoveryOptions } from "./discoveryOptions";
import ProductCard from "../products/ProductCard.jsx";
import { useEffect, useState } from "react";
import useAddToCart from "../cart/useAddToCart.js";
import useStorefront from "./useStorefront";
import BrandPartners from "./BrandPartners";
import CategorySection from "./CategorySection";
import DiscoveryBanner from "./DiscoveryBanner";
import FeaturedProducts from "./FeaturedProducts";
import HeroSection from "./HeroSection";
import ServiceCommitments from "./ServiceCommitments";
import StorefrontFooter from "./StorefrontFooter";
import "./StorefrontPage.css";

export default function StorefrontPage() {
  const { addToCart, addedProducts, addingProductId, message: cartMessage } = useAddToCart();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(0);
  const query = search.trim();
  useEffect(() => {
    if (query === (filters.q ?? "")) return;
    const timer = setTimeout(() => {
      setFilters(current => ({ ...current, q: query || undefined }));
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, filters.q]);

  const browsing = Boolean(filters.all || filters.q || filters.categoryId || filters.brandId);
  const { categoryId, brandId, q, sort } = filters;
  const { results, categories, homepage } = useStorefront(
    browsing ? { categoryId, brandId, q, sort, page } : null
  );
  const { data, isPending, isError, refetch } = results;
  const directory = useCatalogFilters();
  const scoped = useCatalogFilters(categoryId);
  const options = storefrontCategories(categories.data ?? []);
  const prompts = discoveryOptions(options);

  function show(next) {
    setFilters(next);
    setSearch(next.q ?? "");
    setPage(0);
    document.getElementById("featured-products")?.scrollIntoView?.({ behavior: "smooth" });
  }

  return (
    <div className="storefront" data-node-id="3:9206">
      <div className="storefront__content">
        <HeroSection slides={homepage.data?.banners} />
        {categories.isError ? (
          <button className="text-link" onClick={() => categories.refetch()}>Tải lại danh mục</button>
        ) : options.length > 0 && (
          <CategorySection categories={options} activeCategory={categoryId}
            onSelectCategory={id => show({ ...filters, q: query, sort: undefined, brandId: undefined, categoryId: id === categoryId ? undefined : id })}
            onShowAll={() => show({ all: true })} />
        )}
        {cartMessage && <p className="storefront__cart-message" role="status">{cartMessage}</p>}
        {homepage.data?.featuredProducts.length > 0 && (
          <section className="featured" aria-labelledby="promoted-title">
            <div className="featured__heading">
              <h2 className="featured__title" id="promoted-title">Sản phẩm nổi bật</h2>
            </div>
            <div className="product-grid">
              {homepage.data.featuredProducts.map(product => (
                <ProductCard key={product.id} product={product}
                  added={addedProducts.includes(product.id)}
                  adding={addingProductId === product.id}
                  onAddToCart={addToCart} />
              ))}
            </div>
          </section>
        )}
        {scoped.isError && <button className="text-link" onClick={() => scoped.refetch()}>Tải lại thương hiệu</button>}
        <FeaturedProducts
          loading={isPending}
          error={isError}
          onRetry={() => refetch()}
          personalized={data?.personalized}
          browsing={browsing}
          onReset={() => show({})}
          brands={scoped.data?.brands ?? []}
          brandId={brandId}
          onBrandChange={id => show({ ...filters, q: query, brandId: id || undefined })}
          page={page}
          totalPages={data?.totalPages}
          onPageChange={setPage}
          addedProducts={addedProducts}
          addingProductId={addingProductId}
          onAddToCart={addToCart}
          onSearchChange={setSearch}
          products={data?.products ?? []}
          search={search}
        />
        {prompts.length > 0 && <DiscoveryBanner discoveryPrompts={prompts}
          onSelectPrompt={prompt => show(prompt.filters)} />}
        <BrandPartners brands={directory.data?.brands ?? []} onSelect={id => show({ brandId: id })} />
        <ServiceCommitments />
      </div>
      <StorefrontFooter />
    </div>
  );
}
