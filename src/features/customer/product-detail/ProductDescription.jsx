import { useEffect, useId, useRef, useState } from "react";

export default function ProductDescription({ description }) {
  const text = description?.trim();
  const contentId = useId();
  const content = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const element = content.current;
    if (!element || expanded || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      setOverflows(element.scrollHeight > element.clientHeight);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, expanded]);

  if (!text) return null;
  return (
    <section className="product-description">
      <h2 className="product-detail__section-title">Mô tả sản phẩm</h2>
      <p id={contentId} ref={content} className="product-description__text"
        data-collapsed={!expanded && typeof ResizeObserver !== "undefined"}>
        {text}
      </p>
      {overflows && (
        <button type="button" aria-controls={contentId} aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}>
          {expanded ? "Thu gọn" : "Xem thêm"}
        </button>
      )}
    </section>
  );
}
