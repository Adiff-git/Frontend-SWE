import { categories, heroSlides, brands, discoveryPrompts } from "../../../mocks/storefront";
import { useMemo, useState } from "react";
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
  const { data, isPending, isError, refetch } = useStorefront();
  const { addToCart, addedProducts, addingProductId, message: cartMessage } = useAddToCart();
  const [activeCategory, setActiveCategory] = useState("");
  const [search, setSearch] = useState("");

  const visibleProducts = useMemo(() => {
    const products = data?.products ?? [];
    const query = search.trim().toLocaleLowerCase("vi");
    return products.filter((product) => {
      const matchesCategory = !activeCategory || product.category === activeCategory;
      const matchesSearch = !query || `${product.name} ${product.category}`.toLocaleLowerCase("vi").includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [data, activeCategory, search]);

  function selectPrompt(prompt) {
    setSearch(prompt.includes("iPhone") ? "iPhone" : prompt.includes("iPad") ? "iPad" : "laptop");
    setActiveCategory("");
    document.getElementById("featured-products")?.scrollIntoView({ behavior: "smooth" });
  }

  function selectCategory(category) {
    setActiveCategory((current) => current === category ? "" : category);
    document.getElementById("featured-products")?.scrollIntoView({ behavior: "smooth" });
  }

  function showAllCategories() {
    setActiveCategory("");
    document.getElementById("featured-products")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="storefront" data-node-id="3:9206">
      <div className="storefront__content">
        <HeroSection slides={heroSlides} products={data?.products} onAddToCart={addToCart} />
        <CategorySection categories={categories} activeCategory={activeCategory} onSelectCategory={selectCategory} onShowAll={showAllCategories} />
        {cartMessage && <p className="storefront__cart-message" role="status">{cartMessage}</p>}
        <FeaturedProducts
          loading={isPending}
          error={isError}
          onRetry={() => refetch()}
          personalized={data?.personalized}
          hasRecommendations={Boolean(data?.products.length)}
          addedProducts={addedProducts}
          addingProductId={addingProductId}
          onAddToCart={addToCart}
          onSearchChange={setSearch}
          products={visibleProducts}
          search={search}
        />
        <DiscoveryBanner discoveryPrompts={discoveryPrompts} onSelectPrompt={selectPrompt} />
        <BrandPartners brands={brands} />
        <ServiceCommitments />
      </div>
      <StorefrontFooter />
    </div>
  );
}
