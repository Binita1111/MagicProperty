import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Run an async loader whenever `deps` change.
 * Returns { data, error, loading, reload, setData }. Stale responses are ignored.
 */
export function useAsync(loader, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: enabled });
  const run = useRef(0);
  const fn = useRef(loader);
  fn.current = loader;

  const load = useCallback(() => {
    const id = ++run.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    return Promise.resolve()
      .then(() => fn.current())
      .then((data) => id === run.current && setState({ data, error: null, loading: false }))
      .catch((e) => id === run.current && setState((s) => ({ ...s, error: e?.message || "Something went wrong", loading: false })));
  }, []);

  useEffect(() => {
    if (enabled) load();
    else setState({ data: null, error: null, loading: false });
    return () => { run.current++; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  const setData = useCallback((d) => setState((s) => ({ ...s, data: typeof d === "function" ? d(s.data) : d })), []);
  return { ...state, reload: load, setData };
}
