import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IconHistory } from '@tabler/icons-react';
import RecentlyViewed from './RecentlyViewed';

export default function HistoryMenu({ authenticated }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    function closeOutside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [open]);

  function toggle() {
    if (!authenticated || window.innerWidth <= 700) navigate('/profile/recently-viewed');
    else setOpen(value => !value);
  }

  return (
    <div className="history-menu" ref={root} onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        setOpen(false);
        trigger.current.focus();
      }
    }}>
      <button type="button" ref={trigger} className="header__cart" aria-label="Sản phẩm đã xem"
        title="Sản phẩm đã xem" aria-expanded={open} onClick={toggle}>
        <IconHistory size={22} aria-hidden="true" />
      </button>
      {authenticated && open && <div className="history-menu__panel">
        <RecentlyViewed preview />
        <Link className="history-menu__all" to="/profile/recently-viewed">Xem tất cả →</Link>
      </div>}
    </div>
  );
}
