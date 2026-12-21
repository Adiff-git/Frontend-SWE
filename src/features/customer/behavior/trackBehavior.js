import { api } from '../../../api/client';

export async function trackBehavior(auth, event) {
  const roles = auth?.user?.roles;
  if (auth?.status !== 'authenticated' || import.meta.env.VITE_USE_MOCKS === 'true'
    || !roles?.includes('ROLE_USER') || roles.includes('ROLE_ADMIN')) return;

  try {
    await api.post('/api/me/behavior/events', { ...event, clientEventId: crypto.randomUUID() });
  } catch {
    // Analytics must never interrupt navigation or search.
  }
}
