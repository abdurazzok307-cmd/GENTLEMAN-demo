import { useCallback, useEffect, useRef, useState } from 'react';
import api, { errorMessage } from '../services/api';

/** GET helper for dashboard pages: { data, loading, error, reload }. Refetches when url/params change. */
export function useFetch(url, params) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const key = `${url}?${JSON.stringify(params || {})}`;
  const latest = useRef(key);
  latest.current = key;

  const load = useCallback(() => {
    if (!url) return;
    setState((s) => ({ ...s, loading: true, error: '' }));
    api
      .get(url, { params })
      .then(({ data }) => latest.current === key && setState({ data, loading: false, error: '' }))
      .catch((e) => latest.current === key && setState((s) => ({ ...s, loading: false, error: errorMessage(e) })));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(load, [load]);
  return { ...state, reload: load };
}

/** Debounces a fast-changing value (search inputs). */
export function useDebounced(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
