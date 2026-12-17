import { useCallback, useEffect, useState } from 'react';
import { getProductDetailData } from './productDetailApi.js';

const EMPTY_SECTION_ERRORS = { reviews: false, rating: false, similar: false };

function initialState(id, nonce = 0) {
  return {
    id,
    nonce,
    data: null,
    loading: true,
    notFound: false,
    error: null,
    sectionErrors: EMPTY_SECTION_ERRORS,
  };
}

export default function useProductDetail(id) {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState(() => initialState(id));

  useEffect(() => {
    let ignore = false;
    const controller = new AbortController();

    getProductDetailData(id, { signal: controller.signal })
      .then(({ data, sectionErrors }) => {
        if (!ignore) setState({ id, nonce, data, loading: false, notFound: false, error: null, sectionErrors });
      })
      .catch((error) => {
        if (ignore || error?.name === 'AbortError') return;
        const notFound = error?.status === 404;
        setState({
          id,
          nonce,
          data: null,
          loading: false,
          notFound,
          error: notFound ? null : error,
          sectionErrors: EMPTY_SECTION_ERRORS,
        });
      });

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [id, nonce]);

  const retry = useCallback(() => setNonce((value) => value + 1), []);

  const isCurrent = state.id === id && state.nonce === nonce;

  return {
    data: isCurrent ? state.data : null,
    loading: !isCurrent || state.loading,
    notFound: isCurrent && state.notFound,
    error: isCurrent ? state.error : null,
    sectionErrors: isCurrent ? state.sectionErrors : EMPTY_SECTION_ERRORS,
    retry,
  };
}
