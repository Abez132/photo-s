import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import Ajv, { type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, '../..');
const contractRoot = path.join(repoRoot, 'packages/contracts');

export const SERVICE_URLS = {
  auth: process.env.AUTH_URL ?? 'http://localhost:4010',
  album: process.env.ALBUM_URL ?? 'http://localhost:4011',
  upload: process.env.UPLOAD_URL ?? 'http://localhost:4012',
  worker: process.env.WORKER_URL ?? 'http://localhost:4013',
  notification: process.env.NOTIFICATION_URL ?? 'http://localhost:4014',
  report: process.env.REPORT_URL ?? 'http://localhost:4015',
  payment: process.env.PAYMENT_URL ?? 'http://localhost:4016',
} as const;

export type ServiceName = keyof typeof SERVICE_URLS;

type JsonObject = Record<string, unknown>;

interface OpenApiDoc {
  openapi: string;
  info: { title: string };
  paths: Record<string, Record<string, any>>;
  components?: { schemas?: Record<string, unknown>; [key: string]: unknown };
}

interface CompiledOperation {
  pathTemplate: string;
  operation: any;
  doc: OpenApiDoc;
}

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

function loadSpec(file: string): OpenApiDoc {
  return YAML.parse(readFileSync(path.join(contractRoot, 'openapi', file), 'utf8')) as OpenApiDoc;
}

const SPEC_FILES: Record<Exclude<ServiceName, 'worker'>, string> = {
  auth: 'auth.openapi.yaml',
  album: 'album.openapi.yaml',
  upload: 'upload.openapi.yaml',
  notification: 'notification.openapi.yaml',
  report: 'report.openapi.yaml',
  payment: 'payment.openapi.yaml',
};

const docs = new Map<string, OpenApiDoc>();
for (const [name, file] of Object.entries(SPEC_FILES)) docs.set(name, loadSpec(file));

/** The worker only exposes `/health` and `/jobs/failed`; it is covered by the upload/AsyncAPI contracts. */
docs.set('worker', {
  openapi: '3.0.3',
  info: { title: 'Image worker (internal)' },
  paths: {
    '/health': { get: { responses: { '200': { content: { 'application/json': { schema: { type: 'object' } } } } } } },
  },
});

const ajv = new Ajv({ strict: false, allowUnionTypes: true, allErrors: true });
addFormats(ajv);
const validatorCache = new Map<string, ValidateFunction>();

function toJsonSchema(value: unknown): any {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(toJsonSchema);
  const copy: JsonObject = {};
  for (const [key, entry] of Object.entries(value as JsonObject)) {
    if (key === 'nullable' || key === 'example' || key === 'examples') continue;
    copy[key] = toJsonSchema(entry);
  }
  const nullable = (value as JsonObject).nullable === true;
  if (nullable) {
    if (typeof copy.type === 'string') copy.type = [copy.type, 'null'];
    else if (Array.isArray(copy.type) && !copy.type.includes('null')) copy.type = [...copy.type, 'null'];
  }
  return copy;
}

function resolveRef(doc: OpenApiDoc, ref: string): any {
  const parts = ref
    .slice(2)
    .split('/')
    .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'));
  let current: any = doc;
  for (const part of parts) current = current?.[part];
  if (current === undefined) throw new Error(`Unresolved $ref ${ref}`);
  return current;
}

function templateToRegex(template: string): RegExp {
  const source = template
    .split(/(\{[^}]+\})/)
    .map((piece) => (piece.startsWith('{') ? '[^/]+' : piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('');
  return new RegExp(`^${source}$`);
}

function findOperation(service: ServiceName, method: string, pathname: string): CompiledOperation {
  const doc = docs.get(service)!;
  for (const [template, item] of Object.entries(doc.paths)) {
    if (templateToRegex(template).test(pathname)) {
      const operation = (item as any)[method.toLowerCase()];
      if (operation) return { pathTemplate: template, operation, doc };
    }
  }
  // OpenAPI 3.0 path parameters cannot span slashes, but the upload component
  // deliberately serves storage keys like variants/<id>/thumb.webp under /files.
  if (service === 'upload' && pathname.startsWith('/files/')) {
    const operation = (doc.paths['/files/{key}'] as any)?.[method.toLowerCase()];
    if (operation) return { pathTemplate: '/files/{key}', operation, doc };
  }
  throw new Error(`No ${method.toUpperCase()} operation documented for ${service} ${pathname}`);
}

function mediaTypeKey(content: Record<string, unknown>, contentType: string): string | undefined {
  const base = contentType.split(';')[0]!.trim().toLowerCase();
  if (content[base]) return base;
  return Object.keys(content).find((key) => {
    if (!key.includes('*')) return false;
    const prefix = key.split('*')[0]!;
    return base.startsWith(prefix);
  });
}

function validateResponse(service: ServiceName, method: string, pathname: string, status: number, contentType: string, body: unknown): void {
  const { operation, doc, pathTemplate } = findOperation(service, method, pathname);
  const where = `${method.toUpperCase()} ${pathTemplate} -> ${status} (${service})`;
  const responses = operation.responses ?? {};
  const statusKey = String(status);
  const responseEntry = responses[statusKey] ?? responses.default;
  if (!responseEntry) {
    throw new Error(`${where}: status ${status} is not documented in the OpenAPI contract`);
  }
  const response = responseEntry.$ref ? resolveRef(doc, responseEntry.$ref) : responseEntry;
  const content = response.content as Record<string, any> | undefined;
  if (!content) return;

  const key = mediaTypeKey(content, contentType);
  if (!key) {
    throw new Error(`${where}: content type "${contentType}" is not documented (${Object.keys(content).join(', ')})`);
  }
  const schema = content[key]?.schema;
  if (!schema) return;
  if (schema.type === 'string' && schema.format === 'binary') return; // bytes are checked by the caller

  const cacheKey = JSON.stringify(schema);
  let validate = validatorCache.get(cacheKey);
  if (!validate) {
    validate = ajv.compile({ ...toJsonSchema({ components: doc.components }), ...toJsonSchema(schema) });
    validatorCache.set(cacheKey, validate);
  }
  if (!validate(body)) {
    throw new Error(`${where}: response violates the OpenAPI schema:\n${ajv.errorsText(validate.errors, { separator: '\n' })}`);
  }
}

export interface CallOptions {
  token?: string | null;
  body?: unknown;
  form?: FormData;
  query?: Record<string, string | number | boolean | null | undefined>;
  headers?: Record<string, string>;
  /** Set to false to skip contract validation (only for intentionally undocumented probes). */
  validate?: boolean;
}

export interface CallResult<T = any> {
  status: number;
  headers: Headers;
  contentType: string;
  body: T;
  bytes: Buffer;
}

/** Thin HTTP client for the live components; every response is checked against its OpenAPI contract. */
export async function call<T = any>(
  service: ServiceName,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  route: string,
  options: CallOptions = {},
): Promise<CallResult<T>> {
  const url = new URL(route, SERVICE_URLS[service]);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  const headers: Record<string, string> = { Accept: 'application/json, */*', ...(options.headers ?? {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body: BodyInit | undefined;
  if (options.form) body = options.form;
  else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const response = await fetch(url, { method, headers, body, redirect: 'manual' });
  const bytes = Buffer.from(await response.arrayBuffer());
  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('json') && bytes.length > 0;
  const parsed = isJson ? (JSON.parse(bytes.toString('utf8')) as T) : (bytes as unknown as T);

  if (options.validate !== false) {
    validateResponse(service, method, url.pathname, response.status, contentType, isJson ? parsed : undefined);
  }
  return { status: response.status, headers: response.headers, contentType, body: parsed, bytes };
}

/** Loads the AsyncAPI document for static assertions. */
export function loadAsyncApi(): any {
  return YAML.parse(readFileSync(path.join(contractRoot, 'asyncapi', 'gallery-events.asyncapi.yaml'), 'utf8'));
}
