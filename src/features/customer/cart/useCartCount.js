import { useQuery } from '@tanstack/react-query';
import useAuth from '../../../hooks/useAuth';
import { cartQueryOptions } from './cartQueries.js';

export function useCartCount() {
  const { user, generation, isAuthenticated } = useAuth();
  const query = useQuery({
    ...cartQueryOptions({ userId: user?.id, generation, isAuthenticated }),
    select: (data) => data?.totalItemCount ?? 0,
  });

  return query.data ?? 0;
}

export default useCartCount;
