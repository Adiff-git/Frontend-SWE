import { useState } from 'react';
import { createProductShareLink } from './productDetailApi.js';
import './ShareProduct.css';

export default function ShareProduct({ productId }) {
  const [link, setLink] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  // Called only on click: every request counts as a share on the backend.
  async function handleShare() {
    setLoading(true);
    setMessage('');
    try {
      const { shortUrl } = await createProductShareLink(productId);
      setLink(shortUrl);
    } catch (error) {
      setMessage(error?.status === 429
        ? 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.'
        : 'Không thể tạo liên kết chia sẻ. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage('Đã sao chép liên kết.');
    } catch {
      setMessage('Không sao chép được. Hãy chọn liên kết và nhấn Ctrl+C.');
    }
  }

  return (
    <div className="share-product">
      {!link && (
        <button type="button" onClick={handleShare} disabled={loading}>
          {loading ? 'Đang tạo liên kết…' : 'Chia sẻ'}
        </button>
      )}
      {link && (
        <>
          <input
            className="share-product__link"
            aria-label="Liên kết chia sẻ"
            value={link}
            readOnly
            onFocus={(event) => event.target.select()}
          />
          <button type="button" onClick={handleCopy}>Sao chép</button>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Chia sẻ lên Facebook
          </a>
        </>
      )}
      <span className="share-product__message" role="status">{message}</span>
    </div>
  );
}