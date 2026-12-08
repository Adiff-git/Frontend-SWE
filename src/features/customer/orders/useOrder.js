import { useEffect, useState } from "react";
import { getOrder } from "./ordersApi.js";

export default function useOrder(orderId) {
  const [result, setResult] = useState({ orderId: null, order: null, error: null });

  useEffect(() => {
    let cancelled = false;
    getOrder(orderId)
      .then((order) => { if (!cancelled) setResult({ orderId, order, error: null }); })
      .catch((error) => { if (!cancelled) setResult({ orderId, order: null, error }); });
    return () => { cancelled = true; };
  }, [orderId]);

  // Until the saved result belongs to this orderId, we are still loading
  const loading = result.orderId !== orderId;
  const order = loading ? null : result.order;
  const error = loading ? null : result.error;

  return { order, loading, error, notFound: error?.status === 404 };
}