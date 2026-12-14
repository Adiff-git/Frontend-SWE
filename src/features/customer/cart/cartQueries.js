import { getCart } from './cartApi.js';

export function cartQueryKey(userId, generation) {
  return ['cart', userId, generation];
}

export function cartQueryOptions({ userId, generation, isAuthenticated }) {
  return {
    queryKey: cartQueryKey(userId, generation),
    queryFn: ({ signal }) => getCart({ signal }),
    enabled: isAuthenticated && Boolean(userId),
    staleTime: 0,
    retry: false,
  };
}
