import { useQuery } from "@tanstack/react-query";
import { getOrder } from "./ordersApi.js";

export default function useOrder(orderId) {
  const valid = /^[1-9]\d{0,18}$/.test(orderId);
  const { data, isPending, error } = useQuery({
    queryKey: ["orders", "detail", orderId],
    queryFn: () => getOrder(orderId),
    enabled: valid,
    refetchInterval: (query) => query.state.data?.cancellationRequest?.state === "REQUESTED" ? 30000 : false,
    retry: false,
  });
  return { order: data, loading: valid && isPending, error, notFound: !valid || error?.status === 404 };
}
