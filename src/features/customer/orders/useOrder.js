import { useEffect, useState } from "react";
import { getOrder } from "./ordersApi.js";

export default function useOrder(orderId) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getOrder(orderId)
      .then((o) => { if (!cancelled) setOrder(o); })
      .catch((err) => { if (!cancelled) setError(err); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [orderId]);

  return { order, loading, error, notFound: error?.status === 404 };
}