import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ReviewActions } from './ReviewDialog';
import useMyReviews from './useMyReviews';
import ProductLink from '../products/ProductLink';
import ImageLightbox from '../../../components/ImageLightbox';

const pageSize = 10;

export default function MyReviewsScreen() {
  const { data = [], isPending, isError, refetch } = useMyReviews();
  const [requestedPage, setPage] = useState(0);
  const [notice, setNotice] = useState('');
  const [lightbox, setLightbox] = useState(null);
  const pages = Math.ceil(data.length / pageSize);
  const page = Math.max(0, Math.min(requestedPage, pages - 1));

  return <section className="my-reviews">
    <h1>Đánh giá của tôi</h1>
    {notice && <p role="status">{notice}</p>}
    {isPending ? <p>Đang tải đánh giá…</p> : isError ?
      <p role="alert">Không thể tải đánh giá. <button onClick={() => refetch()}>Thử lại</button></p> :
      !data.length ? <p>Bạn chưa có đánh giá nào. <Link to="/profile/orders">Xem đơn hàng</Link></p> :
      data.slice(page * pageSize, (page + 1) * pageSize).map(review => {
        const validImages = (review.images ?? []).filter(
          image => typeof image?.finalUrl === 'string' && image.finalUrl.trim(),
        );
        const photoUrls = validImages.map(image => image.finalUrl.trim());
        return <article key={review.id}>
          <h2>{review.productId ? <ProductLink productId={review.productId}>{review.purchasedProductName || 'Xem sản phẩm'}</ProductLink>
            : review.purchasedProductName || 'Sản phẩm đã mua'}</h2>
          <small>{Object.values(review.purchasedOptions ?? {}).join(' · ')}</small>
          <div className="review-meta">
            <span aria-label={review.rating + ' sao'}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
            <time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString('vi-VN')}</time>
            {review.orderId && <Link to={'/orders/' + review.orderId}>Đơn hàng #{review.orderId}</Link>}
          </div>
          {review.comment && <p>{review.comment}</p>}
          <div className="review-images">
            {validImages.map((image, index) => (
              <button
                key={image.id ?? `${image.finalUrl}-${index}`}
                type="button"
                className="review-image-btn"
                aria-label={`Xem ảnh đánh giá ${index + 1}`}
                onClick={() => setLightbox({ images: photoUrls, index })}
              >
                <img src={image.finalUrl.trim()} alt="" loading="lazy" />
              </button>
            ))}
          </div>
          <ReviewActions review={review} onSaved={action => setNotice(action === 'delete' ? 'Đã xóa đánh giá.' : 'Đã cập nhật đánh giá.')} />
        </article>;
      })}
    {pages > 1 && <nav aria-label="Trang đánh giá" className="review-actions">
      <button disabled={!page} onClick={() => setPage(page - 1)}>Trang trước</button>
      <span>{page + 1} / {pages}</span>
      <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Trang sau</button>
    </nav>}
    <ImageLightbox
      images={lightbox?.images}
      index={lightbox?.index ?? null}
      onChangeIndex={nextIndex => setLightbox(prev => (prev ? { ...prev, index: nextIndex } : null))}
      onClose={() => setLightbox(null)}
    />
  </section>;
}
