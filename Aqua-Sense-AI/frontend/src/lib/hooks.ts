import { useCallback, useEffect, useState } from "react";
import { api, getErrorMessage } from "./api";

export interface ApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
  setData: (value: T | null) => void;
}

export function useApi<T = any>(url: string | null, deps: unknown[] = []): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(!!url);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!url) {
      setData(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get<T>(url)
      .then((response) => {
        if (active) setData(response.data);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, tick, ...deps]);

  const refetch = useCallback(() => setTick((value) => value + 1), []);

  return { data, loading, error, refetch, setData };
}

export function useList<T = any>(url: string | null, deps: unknown[] = []) {
  const state = useApi<any>(url, deps);
  const results: T[] = Array.isArray(state.data)
    ? state.data
    : Array.isArray(state.data?.results)
      ? state.data.results
      : [];
  return { ...state, results, count: state.data?.count ?? results.length };
}
