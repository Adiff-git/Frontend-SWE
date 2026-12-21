import { useContext } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../auth/authContext';
import { trackBehavior } from '../behavior/trackBehavior';

export default function ProductLink({ productId, to = `/products/${productId}`, sourceContext = 'OTHER', onClick, ...props }) {
  const auth = useContext(AuthContext);

  function handleClick(event) {
    onClick?.(event);
    if (!event.defaultPrevented && productId) {
      void trackBehavior(auth, { eventType: 'PRODUCT_CLICK', productId, sourceContext });
    }
  }

  return <Link {...props} to={to} onClick={handleClick} />;
}
