import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Dialog from '../../../components/Dialog';
import Button from '../../../components/Button';
import useAuth from '../../../hooks/useAuth';
import { submitReview } from './reviewsApi';
import './Reviews.css';

const titles = { create: 'Đánh giá sản phẩm', edit: 'Chỉnh sửa đánh giá', delete: 'Xóa đánh giá?' };
const labels = { create: 'Gửi đánh giá', edit: 'Lưu thay đổi', delete: 'Xác nhận xóa' };
const types = ['image/jpeg', 'image/png', 'image/webp'];

function Photo({ image, index, remove }) {
  const photo = useRef(null);
  useEffect(() => {
    if (!image.file) return;
    const preview = URL.createObjectURL(image.file);
    photo.current.src = preview;
    return () => URL.revokeObjectURL(preview);
  }, [image]);
  return <div className="review-photo">
    <img ref={photo} src={image.finalUrl} alt={`Ảnh ${index + 1}`} />
    <button type="button" aria-label={`Xóa ảnh ${index + 1}`} onClick={remove}>×</button>
  </div>;
}

export default function ReviewDialog({ action, review, orderId, item, pendingPreview = false, onClose, onSaved }) {
  const { generation } = useAuth();
  const client = useQueryClient();
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [comment, setComment] = useState(review?.comment ?? '');
  const [images, setImages] = useState(review?.images ?? []);
  const [warning, setWarning] = useState('');
  const deleting = action === 'delete';
  const length = Array.from(comment).length;
  const mutation = useMutation({
    mutationFn: () => submitReview({ action, review, orderId, item, rating, comment, images, generation }),
    retry: false,
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['myReviews'] });
      onSaved(action);
    },
    onError: error => {
      if ([404, 409].includes(error.status)) client.invalidateQueries({ queryKey: ['myReviews'] });
    },
  });

  function addPhotos(event) {
    const files = [...event.target.files];
    event.target.value = '';
    if (files.length + images.length > 10) return setWarning('Chỉ được thêm tối đa 10 ảnh.');
    if (files.some(file => !types.includes(file.type))) return setWarning('Vui lòng chọn ảnh JPEG, PNG hoặc WebP.');
    setWarning('');
    setImages([...images, ...files.map(file => ({ file, key: crypto.randomUUID() }))]);
  }

  return <Dialog open title={titles[action]} onClose={onClose} dismissible={!mutation.isPending}>
    <form className="review-form" onSubmit={event => {
      event.preventDefault();
      if (!mutation.isPending && (deleting || (rating && length <= 2000))) mutation.mutate();
    }}>
      <strong>{item?.productNameSnapshot ?? review?.purchasedProductName}</strong>
      {pendingPreview && <p>Chế độ thử nghiệm. Máy chủ hiện chỉ lưu đánh giá khi đơn hàng đã hoàn thành.</p>}
      <small>{Object.values(item?.variantOptionsSnapshot ?? review?.purchasedOptions ?? {}).join(' · ')}</small>
      {deleting ? <p>Đánh giá và hình ảnh đi kèm sẽ bị xóa. Bạn không thể hoàn tác thao tác này.</p> :
        <fieldset disabled={mutation.isPending}>
          <legend>Chất lượng sản phẩm</legend>
          <div className="review-stars">
            {[1, 2, 3, 4, 5].map(value => <button key={value} type="button"
              aria-label={value + ' sao'} aria-pressed={rating === value}
              onClick={() => setRating(value)}>{value <= rating ? '★' : '☆'}</button>)}
          </div>
          <label>Nhận xét của bạn
            <textarea rows={4} value={comment} placeholder="Chia sẻ trải nghiệm của bạn…"
              onChange={event => setComment(event.target.value)} aria-invalid={length > 2000} />
          </label>
          <small className={length > 2000 ? 'review-danger' : ''}>{length} / 2000</small>
          <div className="review-images">
            {images.map((image, index) => <Photo image={image} index={index} key={image.id ?? image.key}
              remove={() => { setImages(images.filter(entry => entry !== image)); setWarning(''); }} />)}
          </div>
          {images.length < 10 && <label className="review-upload">
            + Thêm hình ảnh ({images.length}/10)
            <input type="file" multiple accept={types.join(',')} onChange={addPhotos} />
          </label>}
          {warning && <p role="alert">{warning}</p>}
        </fieldset>}
      {mutation.isError && <p role="alert">{pendingPreview && mutation.error.status === 409
        ? 'Đánh giá chưa được lưu vì đơn hàng đang chờ xác nhận.'
        : [404, 409].includes(mutation.error.status)
        ? 'Đánh giá hoặc đơn hàng đã thay đổi. Vui lòng đóng và kiểm tra lại.'
        : 'Không thể hoàn tất thao tác. Vui lòng thử lại.'}</p>}
      <div className="review-actions">
        <button type="button" disabled={mutation.isPending} onClick={onClose}>Hủy</button>
        <Button type="submit" loading={mutation.isPending} className={deleting ? 'review-delete' : ''}
          disabled={!deleting && (!rating || length > 2000)}>{labels[action]}</Button>
      </div>
    </form>
  </Dialog>;
}

export function ReviewActions({ review, onSaved }) {
  const [action, setAction] = useState(null);
  return <>
    <div className="review-actions">
      <button type="button" onClick={() => setAction('edit')}>Chỉnh sửa</button>
      <button type="button" className="review-danger" onClick={() => setAction('delete')}>Xóa</button>
    </div>
    {action && <ReviewDialog action={action} review={review} onClose={() => setAction(null)}
      onSaved={type => { setAction(null); onSaved(type); }} />}
  </>;
}
