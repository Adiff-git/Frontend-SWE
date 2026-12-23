import { useEffect, useState } from "react";
import "./ProductReviews.css";
import { ReviewActions } from "../reviews/ReviewDialog";
import useMyReviews from "../reviews/useMyReviews";

const starText = (rating) => "★".repeat(rating) + "☆".repeat(5 - rating);
const AI_SERVICE_BASE_URL =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_AI_URL) || "http://127.0.0.1:8000";

export default function ProductReviews({
  productId,
  reviews = [],
  summary,
  distribution = [],
  sectionErrors,
  onChanged,
}) {
  const history = useMyReviews(reviews.length > 0);
  const owned = new Map(history.data?.map((review) => [review.id, review]));
  const score = summary?.score ?? "Chưa có đánh giá";
  const count = summary?.count ?? "0";
  const numericScore = Number.parseFloat(score);
  const hasScore = Number.isFinite(numericScore);

  const [aiState, setAiState] = useState({ productId: null, data: null, done: false });
  const canFetchAi = Boolean(productId && hasScore);
  const aiDigest = canFetchAi && aiState.productId === productId ? aiState.data : null;
  const aiLoading = canFetchAi && !(aiState.productId === productId && aiState.done);

  useEffect(() => {
    if (!canFetchAi) return undefined;
    const controller = new AbortController();
    fetch(`${AI_SERVICE_BASE_URL}/api/v1/products/${encodeURIComponent(productId)}/review-summary`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted) {
          setAiState({
            productId,
            data: data?.has_reviews && data.summary ? data : null,
            done: true,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAiState({ productId, data: null, done: true });
        }
      });
    return () => controller.abort();
  }, [productId, canFetchAi]);

  return (
    <section className="product-reviews" data-node-id="299:1760">
      <p className="product-detail__eyebrow">ĐÁNH GIÁ SẢN PHẨM</p>
      <h2 className="product-detail__section-title">Đánh giá từ khách hàng</h2>
      {sectionErrors?.rating && <p className="product-reviews__intro" role="status">Không thể tải điểm đánh giá. Vui lòng thử lại sau.</p>}
      {sectionErrors?.reviews && <p className="product-reviews__intro" role="status">Không thể tải danh sách đánh giá. Vui lòng thử lại sau.</p>}

      <div className="product-reviews__summary" data-node-id="299:1766">
        <div className="product-reviews__summary-row">
          <div className="product-reviews__score">
            <strong>{score}</strong>
            <span className="product-reviews__stars" aria-label={hasScore ? `${score} sao` : "Chưa có đánh giá"}>
              {hasScore ? starText(Math.round(numericScore)) : "—"}
            </span>
            <b>Đánh giá trung bình</b>
          </div>

          {distribution.length > 0 && (
            <div className="product-reviews__distribution">
              {distribution.map((row) => (
                <div className="product-reviews__distribution-row" key={row.stars}>
                  <b>{row.stars}</b>
                  <div className="product-reviews__track"><div style={{ width: row.width }} /></div>
                  <span>{row.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="product-reviews__stats">
          <div><span>Đánh giá</span><strong>{count}</strong></div>
          {summary?.purchased != null && <div><span>Đã mua</span><strong>{summary.purchased}</strong></div>}
          {summary?.withPhotos != null && <div><span>Đánh giá có ảnh</span><strong>{summary.withPhotos}</strong></div>}
        </div>
      </div>

      {(aiLoading || aiDigest) && (
        <div className="product-reviews__ai-digest" aria-label="Tóm tắt đánh giá bằng AI">
          <div className="product-reviews__ai-head">
            <span className="product-reviews__ai-badge">✨ Tóm tắt đánh giá bằng AI</span>
            {aiDigest?.verified_purchase_count > 0 && (
              <span className="product-reviews__ai-meta">
                Dựa trên đánh giá từ khách hàng đã mua
              </span>
            )}
          </div>
          {aiLoading ? (
            <p className="product-reviews__ai-loading">Đang tổng hợp nhận xét từ khách hàng…</p>
          ) : (
            <>
              <p className="product-reviews__ai-text">{aiDigest.summary}</p>
              {(aiDigest.pros?.length > 0 || aiDigest.cons?.length > 0) && (
                <div className="product-reviews__ai-tags">
                  {aiDigest.pros?.map((item) => (
                    <span key={`pro-${item}`} className="product-reviews__ai-tag product-reviews__ai-tag--pro">
                      ✓ {item}
                    </span>
                  ))}
                  {aiDigest.cons?.map((item) => (
                    <span key={`con-${item}`} className="product-reviews__ai-tag product-reviews__ai-tag--con">
                      ! {item}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="product-reviews__list">
        {reviews.map((review) => (
          <article className="product-reviews__card" key={review.id ?? `${review.name}-${review.time}`}>
            <div className="product-reviews__card-header">
              <div className="product-reviews__author">
                <span className="product-reviews__avatar">{review.initials}</span>
                <div><strong>{review.name}</strong><span>{review.time}</span></div>
              </div>
              <span className="product-reviews__stars" aria-label={`${review.rating} sao`}>{starText(review.rating)}</span>
            </div>
            {owned.has(review.id) && <strong>Đánh giá của bạn</strong>}
            <h3>{review.title}</h3>
            <p>{review.text}</p>
            {review.photos?.length > 0 && (
              <div className="product-reviews__photos">
                {review.photos.map((photo, index) => (
                  <img key={`${photo}-${index}`} src={photo} alt={`Ảnh sản phẩm từ khách hàng ${index + 1}`} />
                ))}
              </div>
            )}
            {owned.has(review.id) && <ReviewActions review={owned.get(review.id)} onSaved={onChanged} />}
          </article>
        ))}
      </div>
    </section>
  );
}
