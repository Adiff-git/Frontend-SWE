import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

const DEFAULT_MAX_OFFSET = 2_147_483_647;
const DEFAULT_MAX_PAGE = 2_147_483_648;

export function parsePageParam(
  raw,
  { size = 10, maxOffset = DEFAULT_MAX_OFFSET, maxPage = DEFAULT_MAX_PAGE } = {},
) {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return { page: 1, invalidPage: false, invalidOffset: false };
  }
  const trimmed = String(raw).trim();
  if (!/^[1-9][0-9]*$/.test(trimmed)) {
    return { page: 1, invalidPage: true, invalidOffset: false };
  }
  let bigPage;
  try {
    bigPage = BigInt(trimmed);
  } catch {
    return { page: 1, invalidPage: true, invalidOffset: false };
  }
  const zeroBased = bigPage - 1n;
  const maxZeroBasedPage = BigInt(maxPage - 1);
  if (zeroBased > maxZeroBasedPage) {
    return { page: maxPage, invalidPage: false, invalidOffset: true };
  }
  const page = Number(bigPage);
  const invalidOffset =
    maxOffset !== null && maxOffset !== undefined && zeroBased * BigInt(size) > BigInt(maxOffset);
  return { page, invalidPage: false, invalidOffset };
}

export function useListState({ maxOffset = DEFAULT_MAX_OFFSET } = {}) {
  const [params, setParams] = useSearchParams();
  const update = useCallback(
    (key, value) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value) next.set(key, String(value));
          else next.delete(key);
          if (key !== 'page') next.delete('page');
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const size = [10, 25, 50].includes(Number(params.get('size'))) ? Number(params.get('size')) : 10;
  const updateMany = useCallback(
    (values) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          Object.entries(values).forEach(([key, value]) => {
            if (value) next.set(key, String(value));
            else next.delete(key);
          });
          next.delete('page');
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const clear = useCallback(() => setParams({}, { replace: true }), [setParams]);
  const { page: requestedPage, invalidPage, invalidOffset } = parsePageParam(params.get('page'), {
    size,
    maxOffset,
  });
  return {
    params,
    update,
    updateMany,
    size,
    requestedPage,
    invalidPage,
    invalidOffset,
    clear,
  };
}

export function useUrlSyncedInput(urlValue, onCommit, { delay = 300, navigationKey } = {}) {
  const scopeKey = `${navigationKey ?? ''}\u0000${urlValue}`;
  const [prevScope, setPrevScope] = useState(scopeKey);
  const [text, setText] = useState(urlValue);
  const debounceRef = useRef(null);

  if (prevScope !== scopeKey) {
    setPrevScope(scopeKey);
    setText(urlValue);
  }

  useEffect(() => () => clearTimeout(debounceRef.current), [scopeKey]);

  const onChange = (nextValue) => {
    setText(nextValue);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onCommit(nextValue.trim());
    }, delay);
  };

  const commitNow = () => {
    clearTimeout(debounceRef.current);
    onCommit(text.trim());
  };

  const reset = () => {
    clearTimeout(debounceRef.current);
    setText('');
  };

  const cancelPending = () => {
    clearTimeout(debounceRef.current);
  };

  return { value: text, onChange, commitNow, reset, cancelPending };
}
