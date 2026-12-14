import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import useAuth from '../../../hooks/useAuth';
import { api } from '../../../api/client';

export default function useTrackProductView(productId) {
  const { status, user, generation } = useAuth();
  const { key } = useLocation();
  const lastVisit = useRef(null);

  useEffect(() => {
    if (!productId || status !== 'authenticated' || import.meta.env.VITE_USE_MOCKS === 'true') return;
    const visit = [generation, user?.id, key, productId].join('/');
    if (lastVisit.current === visit) return;
    lastVisit.current = visit;
    // Tracking is best effort. The API client preserves the event ID on auth retry.
    async function record() {
      await api.post('/api/me/behavior/events', {
        eventType: 'PRODUCT_VIEW', productId, clientEventId: crypto.randomUUID(),
      });
    }
    record().catch(() => {});
  }, [generation, key, productId, status, user?.id]);
}
