import { useQuery } from '@tanstack/react-query';
import useAuth from '../../../hooks/useAuth';
import { listMyReviews } from './reviewsApi';

export default function useMyReviews(enabled = true) {
  const { user, generation, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['myReviews', user?.id, generation],
    enabled: enabled && isAuthenticated && user?.id != null,
    queryFn: ({ signal }) => listMyReviews(generation, signal),
    staleTime: 30000,
    retry: false,
  });
}
