import { useState } from "react";
import { matchPath, parsePath } from "react-router-dom";
import ProductLink from "../products/ProductLink";
import { IconArrowRight, IconSparkles } from "@tabler/icons-react";
import "./HeroSection.css";

export default function HeroSection({ slides = [] }) {
  const [selected, setSelected] = useState(0);
  const active = selected < slides.length ? selected : 0;
  const slide = slides[active];
  if (!slide) return null;
  const path = slide.linkPath;
  const canNavigate = typeof path === "string" && /^\/(?!\/)[^\\\s]*$/.test(path);
  const productId = canNavigate ? matchPath("/products/:id", parsePath(path).pathname)?.params.id : undefined;
  const details = <>Xem chi tiết <IconArrowRight size={18} /></>;

  return (
    <section className="hero" aria-label="Tin nổi bật">
      <div className="hero__inner">
        <div className="hero__copy">
          <div className="hero__eyebrow-row">
            <span className="hero__badge"><IconSparkles size={14} />CHẠM TECH</span>
          </div>
          <h1 className="hero__title">{slide.title}</h1>
          {slide.subtitle && <p className="hero__subtitle">{slide.subtitle}</p>}
          <div className="hero__actions">
            {canNavigate ? (
              <ProductLink className="storefront-button storefront-button--primary" to={path} productId={productId}>
                {details}
              </ProductLink>
            ) : (
              <button type="button" className="storefront-button storefront-button--primary" disabled>
                {details}
              </button>
            )}
          </div>
        </div>
        <div className="hero__visual">
          <img className="hero__image" src={slide.imageUrl} alt="" />
        </div>
      </div>
      {slides.length > 1 && (
        <div className="hero__pagination">
          {slides.map((banner, index) => (
            <button key={index} type="button"
              className={index === active ? "hero__dot hero__dot--active" : "hero__dot"}
              aria-label={`Xem banner ${index + 1} - ${banner.title}`}
              aria-pressed={index === active}
              onClick={() => setSelected(index)} />
          ))}
        </div>
      )}
    </section>
  );
}
