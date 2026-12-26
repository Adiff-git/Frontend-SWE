import { useEffect, useState } from "react";
import { IconStarFilled } from "@tabler/icons-react";
import "./ProductReviews.css";
import { ReviewActions } from "../reviews/ReviewDialog";
import useMyReviews from "../reviews/useMyReviews";
import ImageLightbox from "../../../components/ImageLightbox";
import { getProductReviews, toReviewsView } from "./productDetailApi";

const starText = (rating) => "★".repeat(rating) + "☆".repeat(5 - rating);
const PAGE_SIZE = 20;
const AI_SERVICE_BASE_URL =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_AI_URL) || "http://127.0.0.1:8000";

const DEFAULT_QUERY = {
  sort: "createdAt,desc",
  rating: null,
  hasImages: false,
  hasComment: false,
  page: 0,
};

const SORT_OPTIONS = [
  { value: "createdAt,desc", label: "Mới nhất" },
  { value: "createdAt,asc", label: "Cũ nhất" },
  { value: "rating,desc", label: "Đánh giá cao nhất" },
  { value: "rating,asc", label: "Đánh giá thấp nhất" },
];

export default function ProductReviews({
  productId,
  reviews = [],
  summary,
  distribution = [],
  totalReviews,
  sectionErrors,
  onChanged,
}) {
  const [queryState, setQueryState] = useState({ productId, ...DEFAULT_QUERY });
  const query = queryState.productId === productId ? queryState : { productId, ...DEFAULT_QUERY };
  const [reloadNonce, setReloadNonce] = useState(0);
  const [filteredState, setFilteredState] = useState({
    key: null,
    items: [],
    totalPages: 0,
    error: false,
  });
  const [lightbox, setLightbox] = useState(null);

  const isDefaultQuery =
    query.sort === DEFAULT_QUERY.sort &&
    query.rating === null &&
    !query.hasImages &&
    !query.hasComment &&
    query.page === 0;

  const queryKey = productId
    ? `${productId}|${query.sort}|${query.rating ?? ""}|${query.hasImages}|${query.hasComment}|${query.page}|${reloadNonce}`
    : null;

  useEffect(() => {
    if (!productId || isDefaultQuery) return undefined;
    const controller = new AbortController();
    getProductReviews(productId, {
      page: query.page,
      size: PAGE_SIZE,
      sort: query.sort,
      rating: query.rating,
      hasImages: query.hasImages ? true : undefined,
      hasComment: query.hasComment ? true : undefined,
      signal: controller.signal,
    })
      .then((pageData) => {
        if (controller.signal.aborted) return;
        const items = toReviewsView(pageData, null, null).reviews;
        const nextTotalPages = Number(pageData?.totalPages) || 0;
        if (query.page > 0 && items.length === 0 && nextTotalPages > 0 && query.page >= nextTotalPages) {
          setQueryState((prev) => {
            const base = prev.productId === productId ? prev : { productId, ...DEFAULT_QUERY };
            return { ...base, page: Math.max(0, nextTotalPages - 1) };
          });
          return;
        }
        setFilteredState({
          key: queryKey,
          items,
          totalPages: nextTotalPages,
          error: false,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        setFilteredState({
          key: queryKey,
          items: [],
          totalPages: 0,
          error: true,
        });
      });
    return () => controller.abort();
  }, [productId, isDefaultQuery, query.page, query.sort, query.rating, query.hasImages, query.hasComment, queryKey]);

  const filterLoading = Boolean(productId && !isDefaultQuery && filteredState.key !== queryKey);
  const filterError = Boolean(productId && !isDefaultQuery && filteredState.key === queryKey && filteredState.error);
  const displayedReviews = isDefaultQuery || !productId ? reviews : filteredState.key === queryKey ? filteredState.items : [];
  const defaultTotalPages = totalReviews > 0 ? Math.ceil(totalReviews / PAGE_SIZE) : 0;
  const totalPages = !productId
    ? 0
    : isDefaultQuery
      ? defaultTotalPages
      : filteredState.key === queryKey
        ? filteredState.totalPages
        : 0;
  const activeLightbox = lightbox?.productId === productId ? lightbox : null;

  const history = useMyReviews(reviews.length > 0 || displayedReviews.length > 0);
  const owned = new Map(history.data?.map((review) => [review.id, review]));
  const score = summary?.score ?? "Chưa có đánh giá";
  const count = summary?.count ?? "0";
  const numericScore = Number.parseFloat(score);
  const hasScore = Number.isFinite(numericScore);
  const showControls = Boolean(productId && (hasScore || reviews.length > 0));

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

  function updateQuery(patch) {
    setQueryState((prev) => {
      const base = prev.productId === productId ? prev : { productId, ...DEFAULT_QUERY };
      return { ...base, ...patch, page: patch.page ?? 0 };
    });
  }

  function handleReviewChanged(action) {
    if (!isDefaultQuery) setReloadNonce((n) => n + 1);
    onChanged?.(action);
  }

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

      {showControls && (
        <div className="product-reviews__controls">
          <div className="product-reviews__filters" role="group" aria-label="Bộ lọc đánh giá">
            <button
              type="button"
              className={`product-reviews__filter-chip${query.rating === null && !query.hasImages && !query.hasComment ? " is-active" : ""}`}
              aria-pressed={query.rating === null && !query.hasImages && !query.hasComment}
              onClick={() => updateQuery({ rating: null, hasImages: false, hasComment: false })}
            >
              Tất cả
            </button>
            {[5, 4, 3, 2, 1].map((stars) => (
              <button
                key={stars}
                type="button"
                className={`product-reviews__filter-chip product-reviews__filter-chip--star${query.rating === stars ? " is-active" : ""}`}
                aria-label={`${stars} sao`}
                aria-pressed={query.rating === stars}
                onClick={() => updateQuery({ rating: query.rating === stars ? null : stars })}
              >
                <span>{stars}</span>
                <IconStarFilled size={14} className="product-reviews__filter-star-icon" aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              className={`product-reviews__filter-chip${query.hasImages ? " is-active" : ""}`}
              aria-pressed={query.hasImages}
              onClick={() => updateQuery({ hasImages: !query.hasImages })}
            >
              Có hình ảnh
            </button>
            <button
              type="button"
              className={`product-reviews__filter-chip${query.hasComment ? " is-active" : ""}`}
              aria-pressed={query.hasComment}
              onClick={() => updateQuery({ hasComment: !query.hasComment })}
            >
              Có nhận xét
            </button>
          </div>

          <label className="product-reviews__sort">
            <span>Sắp xếp</span>
            <select
              aria-label="Sắp xếp đánh giá"
              value={query.sort}
              onChange={(event) => updateQuery({ sort: event.target.value })}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {filterLoading && (
        <p className="product-reviews__state" role="status">Đang lọc đánh giá…</p>
      )}
      {filterError && (
        <p className="product-reviews__state" role="alert">
          Không thể tải đánh giá theo bộ lọc. Vui lòng thử lại.{" "}
          <button
            type="button"
            className="product-reviews__retry-btn"
            onClick={() => setReloadNonce((n) => n + 1)}
          >
            Thử lại
          </button>
        </p>
      )}
      {!filterLoading && !filterError && !isDefaultQuery && displayedReviews.length === 0 && (
        <p className="product-reviews__state" role="status">Không có đánh giá nào phù hợp với bộ lọc.</p>
      )}

      <div className="product-reviews__list">
        {displayedReviews.map((review) => (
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
                  <button
                    key={`${photo}-${index}`}
                    type="button"
                    className="product-reviews__photo-btn"
                    aria-label={`Xem ảnh sản phẩm từ khách hàng ${index + 1}`}
                    onClick={() => setLightbox({ productId, images: review.photos, index })}
                  >
                    <img src={photo} alt="" />
                  </button>
                ))}
              </div>
            )}
            {owned.has(review.id) && <ReviewActions review={owned.get(review.id)} onSaved={handleReviewChanged} />}
          </article>
        ))}
      </div>

      {(totalPages > 1 || query.page > 0) && (
        <nav aria-label="Trang đánh giá sản phẩm" className="product-reviews__pagination">
          <button
            type="button"
            disabled={query.page <= 0 || filterLoading}
            onClick={() => updateQuery({ page: query.page - 1 })}
          >
            Trang trước
          </button>
          <span>{query.page + 1} / {Math.max(totalPages, query.page + 1)}</span>
          <button
            type="button"
            disabled={query.page + 1 >= totalPages || filterLoading}
            onClick={() => updateQuery({ page: query.page + 1 })}
          >
            Trang sau
          </button>
        </nav>
      )}

      <ImageLightbox
        images={activeLightbox?.images}
        index={activeLightbox?.index ?? null}
        onChangeIndex={(nextIndex) => setLightbox((prev) => (prev ? { ...prev, index: nextIndex } : null))}
        onClose={() => setLightbox(null)}
      />
    </section>
  );
}
