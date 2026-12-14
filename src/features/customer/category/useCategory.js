import { useEffect, useState } from "react";
import { getCategoryProducts } from "./categoryApi";

export default function useCategoryProducts(categoryId, filters, sort, page, q) {
  const [state, setState] = useState({ products: [], total: 0, error: null });

  useEffect(() => {
    let ignore = false;
    const request = { categoryId, filters, sort, page, q };

    getCategoryProducts(request)
      .then(({ items, total }) => {
        if (!ignore) setState({ ...request, products: items, total, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ ...request, products: [], total: 0, error });
      });

    return () => { ignore = true; };
  }, [categoryId, filters, sort, page, q]);

  // Until the response for the current inputs arrives, we are loading
  const isCurrent = state.q === q && state.categoryId === categoryId && state.filters === filters
    && state.sort === sort && state.page === page;

  return {
    products: isCurrent ? state.products : [],
    total: isCurrent ? state.total : 0,
    loading: !isCurrent,
    error: isCurrent ? state.error : null,
  };
}
