import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './ImageLightbox.css';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function normalizeImage(item, index) {
  if (typeof item === 'string') {
    return { url: item.trim(), alt: `Ảnh phóng to ${index + 1}` };
  }
  const rawUrl = item?.url ?? item?.finalUrl ?? '';
  return {
    url: typeof rawUrl === 'string' ? rawUrl.trim() : '',
    alt: item?.alt || `Ảnh phóng to ${index + 1}`,
  };
}

export default function ImageLightbox({ images = [], index = null, onChangeIndex, onClose }) {
  const overlayRef = useRef(null);
  const closeButtonRef = useRef(null);
  const previouslyFocusedRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const onChangeIndexRef = useRef(onChangeIndex);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onChangeIndexRef.current = onChangeIndex;
  }, [onChangeIndex]);

  const list = Array.isArray(images) ? images.map(normalizeImage).filter((item) => item.url) : [];
  const open = index !== null && index >= 0 && index < list.length;
  const total = list.length;

  useEffect(() => {
    if (!open) return undefined;

    previouslyFocusedRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const siblings = [...document.body.children].filter((el) => el !== overlayRef.current);
    const previousInert = siblings.map((el) => el.inert);
    siblings.forEach((el) => {
      el.inert = true;
    });

    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      siblings.forEach((el, idx) => {
        el.inert = previousInert[idx];
      });
      previouslyFocusedRef.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }

      if (event.key === 'ArrowLeft' && total > 1) {
        event.preventDefault();
        onChangeIndexRef.current?.((index - 1 + total) % total);
        return;
      }

      if (event.key === 'ArrowRight' && total > 1) {
        event.preventDefault();
        onChangeIndexRef.current?.((index + 1) % total);
        return;
      }

      if (event.key === 'Tab') {
        const focusables = overlayRef.current?.querySelectorAll(FOCUSABLE_SELECTOR);
        if (!focusables || focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey) {
          if (document.activeElement === first || !overlayRef.current?.contains(document.activeElement)) {
            last.focus();
            event.preventDefault();
          }
        } else if (document.activeElement === last || !overlayRef.current?.contains(document.activeElement)) {
          first.focus();
          event.preventDefault();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, index, total]);

  if (!open) return null;

  const current = list[index];

  return createPortal(
    <div
      ref={overlayRef}
      className="image-lightbox__overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh phóng to"
      onClick={onClose}
    >
      <div className="image-lightbox__stage" onClick={(event) => event.stopPropagation()}>
        <button
          ref={closeButtonRef}
          type="button"
          className="image-lightbox__close"
          aria-label="Đóng ảnh"
          onClick={onClose}
        >
          ×
        </button>

        {total > 1 && (
          <button
            type="button"
            className="image-lightbox__nav image-lightbox__nav--prev"
            aria-label="Ảnh trước"
            onClick={() => onChangeIndex?.((index - 1 + total) % total)}
          >
            ‹
          </button>
        )}

        <img className="image-lightbox__img" src={current.url} alt={current.alt} />

        {total > 1 && (
          <button
            type="button"
            className="image-lightbox__nav image-lightbox__nav--next"
            aria-label="Ảnh tiếp theo"
            onClick={() => onChangeIndex?.((index + 1) % total)}
          >
            ›
          </button>
        )}

        {total > 1 && (
          <div className="image-lightbox__counter" aria-live="polite">
            {index + 1} / {total}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
