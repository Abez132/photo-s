import { readToken } from './session';

/**
 * Browser-facing addresses of every component. The web app integrates with each
 * component through its published HTTP contract; there is no shared database
 * access and no server-side shortcut.
 */
export const API_BASE = {
  auth: process.env.NEXT_PUBLIC_AUTH_URL ?? 'http://localhost:4010',
  album: process.env.NEXT_PUBLIC_ALBUM_URL ?? 'http://localhost:4011',
  upload: process.env.NEXT_PUBLIC_UPLOAD_URL ?? 'http://localhost:4012',
  notification: process.env.NEXT_PUBLIC_NOTIFICATION_URL ?? 'http://localhost:4014',
  report: process.env.NEXT_PUBLIC_REPORT_URL ?? 'http://localhost:4015',
  payment: process.env.NEXT_PUBLIC_PAYMENT_URL ?? 'http://localhost:4016',
} as const;

export type ServiceName = keyof typeof API_BASE;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  /** JSON body. Ignored when `form` is provided. */
  body?: unknown;
  /** Multipart body (file upload). */
  form?: FormData;
  query?: Record<string, string | number | boolean | null | undefined>;
  /** Send the stored bearer token. Defaults to true. */
  auth?: boolean;
  signal?: AbortSignal;
}

function buildUrl(service: ServiceName, path: string, query?: ApiOptions['query']): string {
  const url = new URL(path, `${API_BASE[service]}/`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

export async function api<T>(service: ServiceName, path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.auth !== false) {
    const token = readToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(service, path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', `Cannot reach the ${service} component. Is it running?`);
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const payload = text ? safeJson(text) : null;

  if (!response.ok) {
    const errorBody = (payload as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(
      response.status,
      errorBody?.code ?? 'HTTP_ERROR',
      errorBody?.message ?? `Request failed with HTTP ${response.status}`,
      errorBody?.details,
    );
  }

  return payload as T;
}

/** Fetches an authenticated file (PDF / Excel export) and hands it to the browser. */
export async function downloadFile(
  service: ServiceName,
  path: string,
  filename: string,
  query?: ApiOptions['query'],
): Promise<void> {
  const token = readToken();
  const response = await fetch(buildUrl(service, path, query), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    const parsed = text ? (safeJson(text) as { error?: { message?: string } } | null) : null;
    throw new ApiError(response.status, 'DOWNLOAD_FAILED', parsed?.error?.message ?? 'Export failed');
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Fire-and-forget analytics call used by the album pages. */
export function recordEvent(albumId: string, type: 'VIEW' | 'DOWNLOAD', photoId?: string): void {
  void api('report', '/events', {
    method: 'POST',
    body: { albumId, type, ...(photoId ? { photoId } : {}) },
  }).catch(() => undefined);
}
