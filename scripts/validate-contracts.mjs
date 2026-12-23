#!/usr/bin/env node
/**
 * Static contract check.
 *
 * Parses every OpenAPI and AsyncAPI document, resolves internal $ref pointers,
 * checks that each operation documents at least one response and that component
 * schemas are valid JSON Schema for Ajv. It runs in CI before any service
 * starts, so a typo in a contract fails the build instead of the demo.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const contracts = path.join(root, 'packages/contracts');

const ajv = new Ajv({ strict: false, allowUnionTypes: true, validateFormats: false });
addFormats(ajv);

let failures = 0;
let checkedRefs = 0;

function fail(file, message) {
  failures += 1;
  console.error(`  FAIL ${file}: ${message}`);
}

function resolvePointer(doc, ref, file) {
  if (!ref.startsWith('#/')) {
    fail(file, `external $ref is not allowed here: ${ref}`);
    return undefined;
  }
  checkedRefs += 1;
  const parts = ref
    .slice(2)
    .split('/')
    .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'));
  let current = doc;
  for (const part of parts) {
    if (current === null || typeof current !== 'object' || !(part in current)) {
      fail(file, `unresolved $ref: ${ref}`);
      return undefined;
    }
    current = current[part];
  }
  return current;
}

function walkRefs(value, doc, file, seen = new Set()) {
  if (value === null || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    value.forEach((entry) => walkRefs(entry, doc, file, seen));
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (key === '$ref' && typeof entry === 'string') resolvePointer(doc, entry, file);
    else walkRefs(entry, doc, file, seen);
  }
}

function toJsonSchema(schema) {
  if (schema === null || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(toJsonSchema);
  const copy = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === 'nullable') continue;
    if (key === 'example' || key === 'examples') continue;
    copy[key] = toJsonSchema(value);
  }
  if (schema.nullable === true) {
    if (typeof copy.type === 'string') copy.type = [copy.type, 'null'];
    else if (Array.isArray(copy.type) && !copy.type.includes('null')) copy.type = [...copy.type, 'null'];
  }
  return copy;
}

async function checkOpenApi(file) {
  const raw = await readFile(file, 'utf8');
  let doc;
  try {
    doc = YAML.parse(raw);
  } catch (error) {
    fail(file, `YAML parse error: ${error.message}`);
    return;
  }
  const label = path.relative(root, file);
  if (!String(doc.openapi ?? '').startsWith('3.')) fail(label, 'missing openapi 3.x version');
  if (!doc.info?.title) fail(label, 'missing info.title');
  if (!doc.paths || Object.keys(doc.paths).length === 0) fail(label, 'no paths');

  const operationIds = new Set();
  for (const [route, item] of Object.entries(doc.paths ?? {})) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']) {
      const operation = item?.[method];
      if (!operation) continue;
      const id = `${method.toUpperCase()} ${route}`;
      if (operation.operationId) {
        if (operationIds.has(operation.operationId)) fail(label, `duplicate operationId ${operation.operationId}`);
        operationIds.add(operation.operationId);
      }
      const responses = operation.responses ?? {};
      if (Object.keys(responses).length === 0) fail(label, `${id} has no documented responses`);
      for (const code of Object.keys(responses)) {
        if (!/^([1-5]\d\d|default)$/.test(code)) fail(label, `${id} has invalid response code ${code}`);
      }
      if (operation.requestBody && !operation.requestBody.content) fail(label, `${id} has a requestBody without content`);
    }
  }

  walkRefs(doc, doc, label);
  if (!doc.components?.schemas) fail(label, 'no component schemas to validate');
  const schemaRoot = toJsonSchema({ components: doc.components });
  for (const name of Object.keys(doc.components?.schemas ?? {})) {
    try {
      ajv.compile({ ...schemaRoot, $ref: `#/components/schemas/${name}` });
    } catch (error) {
      fail(label, `schema ${name} is not valid JSON Schema: ${error.message}`);
    }
  }
  if (failures === 0) console.log(`  ok   ${label} (${Object.keys(doc.paths).length} paths)`);
}

async function checkAsyncApi(file) {
  const raw = await readFile(file, 'utf8');
  let doc;
  try {
    doc = YAML.parse(raw);
  } catch (error) {
    fail(file, `YAML parse error: ${error.message}`);
    return;
  }
  const label = path.relative(root, file);
  if (!String(doc.asyncapi ?? '').startsWith('2.')) fail(label, 'missing asyncapi 2.x version');
  if (!doc.channels || Object.keys(doc.channels).length === 0) fail(label, 'no channels');
  for (const [name, channel] of Object.entries(doc.channels ?? {})) {
    if (!channel.publish && !channel.subscribe) fail(label, `channel ${name} has no publish/subscribe operation`);
    if (!channel.description) fail(label, `channel ${name} has no description`);
  }
  walkRefs(doc, doc, label);
  const schemaRoot = toJsonSchema({ components: doc.components });
  for (const name of Object.keys(doc.components?.schemas ?? {})) {
    try {
      ajv.compile({ ...schemaRoot, $ref: `#/components/schemas/${name}` });
    } catch (error) {
      fail(label, `schema ${name} is not valid JSON Schema: ${error.message}`);
    }
  }
  if (failures === 0) console.log(`  ok   ${label} (${Object.keys(doc.channels).length} channels)`);
}

const openapiDir = path.join(contracts, 'openapi');
const asyncapiDir = path.join(contracts, 'asyncapi');
console.log('Contract check');

for (const file of (await readdir(openapiDir)).filter((name) => name.endsWith('.yaml')).sort()) {
  await checkOpenApi(path.join(openapiDir, file));
}
for (const file of (await readdir(asyncapiDir)).filter((name) => name.endsWith('.yaml')).sort()) {
  await checkAsyncApi(path.join(asyncapiDir, file));
}

console.log(`${checkedRefs} internal references resolved`);
if (failures > 0) {
  console.error(`${failures} contract problem(s)`);
  process.exit(1);
}
console.log('All contracts valid');
