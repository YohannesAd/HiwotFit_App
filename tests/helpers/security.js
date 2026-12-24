import { readFile } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { SourceTextModule, SyntheticModule } from 'node:vm';
import { NextResponse } from 'next/server.js';

const root = resolve(import.meta.dirname, '../..');
export const userId = '507f1f77bcf86cd799439011';
export const otherId = '507f191e810c19729de860ea';
export const secret = 'test-only-configuration-0123456789abcdef0123456789';
export const request = (body, url = 'https://app.example.com/api/test') => new Request(url, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

// Load real application modules, replacing only framework I/O and persistence.
// No test loads .env files, opens a database connection, or sends email.
export function createLoader(overrides = {}) {
  const pending = [];
  const dependencies = {
    'next/server': { NextResponse, after: callback => pending.push(callback) },
    'next/headers': { cookies: async () => ({ get: () => undefined }) },
    '@/lib/db/connect': { default: async () => {} },
    ...overrides,
  };
  function fileFor(specifier, parent = root + '/index.js') {
    let path;
    if (specifier.startsWith('@/')) path = resolve(root, 'src', specifier.slice(2));
    else if (specifier.startsWith('.')) path = resolve(dirname(parent), specifier);
    else if (specifier.startsWith(root)) path = specifier;
    else return null;
    return extname(path) ? path : path + '.js';
  }
  const replacements = new Map(Object.entries(dependencies).map(([key, value]) => [fileFor(key) || key, value]));
  const modules = new Map();
  async function moduleFor(specifier, parent) {
    const path = fileFor(specifier, parent);
    const key = path || specifier;
    if (modules.has(key)) return modules.get(key);
    let loadedModule;
    if (replacements.has(key) || !path) {
      const exports = replacements.has(key) ? replacements.get(key) : await import(specifier);
      loadedModule = new SyntheticModule(Object.keys(exports), function () {
        for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
      });
    } else {
      if (path.includes('/models/') || path.includes('\\models\\')) {
        throw new Error('Persistence must be explicitly mocked: ' + path);
      }
      loadedModule = new SourceTextModule(await readFile(path, 'utf8'), { identifier: path });
    }
    modules.set(key, loadedModule);
    if (loadedModule instanceof SourceTextModule) {
      await loadedModule.link(child => moduleFor(child, path));
    }
    return loadedModule;
  }
  return {
    async load(file) {
      const loadedModule = await moduleFor(resolve(root, file));
      if (loadedModule.status !== 'evaluated') await loadedModule.evaluate();
      return loadedModule.namespace;
    },
    async flushAfter() {
      while (pending.length) await pending.shift()();
    },
    pending,
  };
}

function matches(record, query) {
  return Object.entries(query).every(([key, value]) => {
    if (key === '$or') return value.some(part => matches(record, part));
    const actual = record[key];
    if (value && typeof value === 'object' && !(value instanceof Date) && value._bsontype !== 'ObjectId') {
      return Object.entries(value).every(([operator, expected]) => {
        if (operator === '$gt') return actual != null && actual > expected;
        if (operator === '$lt') return actual != null && actual < expected;
        if (operator === '$type') return typeof actual === expected;
        if (operator === '$exists') return (actual !== undefined) === expected;
        throw new Error('Unsupported query: ' + operator);
      });
    }
    return String(actual) === String(value);
  });
}

function update(record, changes) {
  Object.assign(record, changes.$set || {});
  for (const [key, amount] of Object.entries(changes.$inc || {})) record[key] = (record[key] || 0) + amount;
  for (const key of Object.keys(changes.$unset || {})) delete record[key];
}

function queryResult(value) {
  const result = Promise.resolve(value);
  result.select = () => result;
  result.lean = () => result;
  result.sort = () => result;
  result.limit = () => result;
  result.skip = () => result;
  return result;
}

export function memoryRepository(initial = []) {
  const records = structuredClone(initial);
  const calls = [];
  return {
    records, calls,
    findOne(query) { calls.push({ method: 'findOne', query }); return queryResult(structuredClone(records.find(doc => matches(doc, query)) || null)); },
    findById(id) { calls.push({ method: 'findById', id }); return queryResult(structuredClone(records.find(doc => String(doc._id) === String(id)) || null)); },
    find(query) { calls.push({ method: 'find', query }); return queryResult(structuredClone(records.filter(doc => matches(doc, query)))); },
    countDocuments(query) { calls.push({ method: 'countDocuments', query }); return Promise.resolve(records.filter(doc => matches(doc, query)).length); },
    aggregate(pipeline) { calls.push({ method: 'aggregate', pipeline }); return Promise.resolve([]); },
    findOneAndUpdate(query, changes, options = {}) {
      calls.push({ method: 'findOneAndUpdate', query, changes, options });
      let record = records.find(doc => matches(doc, query));
      if (!record && options.upsert) {
        if (records.some(doc => doc._id === query._id)) {
          const rejected = Promise.reject(Object.assign(new Error('Duplicate key'), { code: 11000 }));
          rejected.select = () => rejected;
          return rejected;
        }
        record = { _id: query._id, ...changes.$setOnInsert };
        records.push(record);
      }
      if (record) update(record, changes);
      return queryResult(structuredClone(record || null));
    },
    async updateOne(query, changes, options = {}) {
      calls.push({ method: 'updateOne', query, changes, options });
      let record = records.find(doc => matches(doc, query));
      if (!record && options.upsert) { record = { _id: query._id }; records.push(record); }
      if (!record) return { modifiedCount: 0 };
      update(record, changes);
      return { modifiedCount: 1 };
    },
    async findOneAndDelete(query) {
      calls.push({ method: 'findOneAndDelete', query });
      const index = records.findIndex(doc => matches(doc, query));
      return index < 0 ? null : records.splice(index, 1)[0];
    },
    async exists(query) { return records.some(doc => matches(doc, query)); },
    async create(data) {
      const record = { _id: '507f1f77bcf86cd799439012', ...structuredClone(data) };
      calls.push({ method: 'create', data });
      records.push(record);
      return structuredClone(record);
    },
  };
}
