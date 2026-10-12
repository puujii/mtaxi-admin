const BASE = import.meta.env.VITE_API_URL ?? '';

const ACCESS_KEY = 'mtaxi_admin_access';
const REFRESH_KEY = 'mtaxi_admin_refresh';

export const tokens = {
  get access() { return localStorage.getItem(ACCESS_KEY); },
  get refresh() { return localStorage.getItem(REFRESH_KEY); },
  save(access: string, refresh: string) {
    localStorage.setItem(ACCESS_KEY, access);
    localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

export class ApiError extends Error {
  readonly code: string;
  readonly status?: number;

  constructor(code: string, message: string, status?: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (!tokens.refresh) return false;
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${BASE}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: tokens.refresh }),
      });
      if (!res.ok) throw new Error('refresh failed');
      const data = await res.json();
      tokens.save(data.accessToken, data.refreshToken);
      return true;
    } catch {
      tokens.clear();
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(tokens.access ? { Authorization: `Bearer ${tokens.access}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    // fetch нь сүлжээ тасрахад TypeError шиддэг. Үүнийг ApiError болгож
    // хөрвүүлэхгүй бол дуудагч тал "Алдаа гарлаа" гэсэн ойлгомжгүй
    // бичиг харуулна — сервер унтарсан ч, нууц үг буруу ч ижилхэн.
    throw new ApiError(
      'NETWORK',
      `Сервер рүү холбогдож чадсангүй (${BASE}). Ажиллаж байгаа эсэхийг шалгана уу.`,
    );
  }

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await tryRefresh()) return request<T>(path, init, false);
  }

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = (body as { error?: { code: string; message: string } }).error;
    throw new ApiError(err?.code ?? 'ERROR', err?.message ?? 'Алдаа гарлаа', res.status);
  }

  return body as T;
}

export const api = {
  get: <T>(path: string, query?: Record<string, string | number | undefined>) => {
    const qs = query
      ? '?' + new URLSearchParams(
          Object.entries(query)
            .filter(([, v]) => v !== undefined && v !== '')
            .map(([k, v]) => [k, String(v)]),
        )
      : '';
    return request<T>(`${path}${qs}`);
  },
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

/**
 * Эрх шалгадаг эндпойнтоос файл татаж, түр blob холбоос үүсгэнэ.
 *
 * Баримт бичгийн зам нь Authorization толгой шаарддаг тул
 * `<img src="...">` шууд ажиллахгүй.
 *
 * Дуусахад URL.revokeObjectURL-ээр чөлөөлнө.
 */
/** Эрх шалгадаг CSV-г татаж, файл болгон хадгалуулна */
export async function downloadFile(path: string, filename: string) {
  const url = await fetchBlobUrl(path);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function fetchBlobUrl(path: string): Promise<string> {
  const res = await fetch(`${BASE}/api${path}`, {
    headers: tokens.access ? { Authorization: `Bearer ${tokens.access}` } : {},
  });

  if (!res.ok) {
    throw new ApiError('FILE_FETCH_FAILED', 'Файлыг татаж чадсангүй', res.status);
  }

  return URL.createObjectURL(await res.blob());
}
