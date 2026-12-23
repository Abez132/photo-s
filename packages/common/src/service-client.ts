import { env } from './env.js';
import { notFound, timeout, upstream } from './errors.js';
import { createLogger } from './logger.js';

const log = createLogger('service-client');

export type ComponentName = keyof typeof env.services;

export interface CallOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Forwarded as a Bearer token when the call happens on behalf of a user. */
  token?: string | null;
  /** Adds the service-to-service key for `/internal/*` routes. */
  internal?: boolean;
  query?: Record<string, string | number | boolean | undefined | null>;
  timeoutMs?: number;
  retries?: number;
}

/**
 * The only way one component calls another synchronously.
 *
 * Centralising it keeps the integration pattern explicit (mediated, loose
 * coupling: no component knows another's hostname or auth scheme) and gives
 * every inter-component call a deadline instead of hanging a request thread.
 */
export async function callService<T>(
  component: ComponentName,
  path: string,
  options: CallOptions = {},
): Promise<T> {
  const baseUrl = env.services[component];
  const method = options.method ?? 'GET';
  const timeoutMs = options.timeoutMs ?? 5000;
  const retries = options.retries ?? (method === 'GET' ? 1 : 0);

  const url = new URL(path.replace(/^\/+/, '/'), baseUrl.replace(/\/+$/, '') + '/');
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.internal) headers['x-internal-key'] = env.internalApiKey;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const text = await response.text();
      const parsed = text ? safeJson(text) : null;

      if (!response.ok) {
        const message =
          (parsed as { error?: { message?: string } } | null)?.error?.message ??
          `HTTP ${response.status}`;
        if (response.status === 404) throw notFound(message);
        throw upstream(component, `${method} ${url.pathname} -> ${response.status}: ${message}`, parsed);
      }
      return parsed as T;
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      const isAbort = error instanceof Error && error.name === 'AbortError';
      // A component-level 4xx/5xx AppError is a real answer: do not retry.
      if (error instanceof Error && error.name === 'AppError') throw error;
      if (attempt === retries) break;
      log.warn('retrying_service_call', {
        component,
        path,
        attempt,
        error: isAbort ? 'timeout' : error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (lastError instanceof Error && lastError.name === 'AbortError') {
    throw timeout(component, timeoutMs);
  }
  if (lastError instanceof Error && lastError.name === 'AppError') throw lastError;
  throw upstream(component, lastError instanceof Error ? lastError.message : 'unreachable');
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
