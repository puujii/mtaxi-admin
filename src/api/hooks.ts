import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './client';

/**
 * Дата татах энгийн hook.
 *
 * `loading` — анх удаа (өгөгдөл байхгүй үед) ачаалж байна;
 * `refreshing` — өмнөх өгөгдлөө харуулсан хэвээр дахин татаж байна.
 * Ингэснээр шүүлт солиход хүснэгт анивчилгүй, бүдгэрч л шинэчлэгдэнэ.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Хуучин хүсэлтийн хариу шинийг дарахаас хамгаална
  const seq = useRef(0);

  const run = useCallback(async () => {
    const id = ++seq.current;
    setBusy(true);
    setError(null);
    try {
      const result = await fn();
      if (id === seq.current) setData(result);
    } catch (e) {
      if (id === seq.current) setError(e instanceof ApiError ? e.message : 'Алдаа гарлаа');
    } finally {
      if (id === seq.current) setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { void run(); }, [run]);

  return { data, loading: busy && data === null, refreshing: busy && data !== null, error, reload: run };
}

/** Бичиж дуусахыг хүлээгээд утгыг өгнө (хайлтын талбарт) */
export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}
