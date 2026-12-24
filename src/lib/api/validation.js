import { ApiError } from './http.js';

export function object(value, label = 'Request body') {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value instanceof Date) {
    throw new ApiError(400, label + ' must be an object');
  }
  return value;
}

export async function readJson(request) {
  return object(await request.json());
}

export function text(value, label, { min = 0, max = Infinity, trim = true } = {}) {
  if (typeof value !== 'string') throw new ApiError(400, label + ' must be a string');
  const result = trim ? value.trim() : value;
  if (result.length < min || result.length > max) throw new ApiError(400, 'Invalid ' + label);
  return result;
}

export function number(value, label, { min = -Infinity, max = Infinity, integer = false } = {}) {
  // Preserve Mongoose's useful decimal-string inputs, excluding empty strings,
  // booleans, arrays, non-finite values, and coercion such as hexadecimal strings.
  if (typeof value === 'string' && /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) value = Number(value);
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isSafeInteger(value))) {
    throw new ApiError(400, 'Invalid ' + label);
  }
  return value;
}

export function choice(value, choices, label) {
  if (!choices.includes(value)) throw new ApiError(400, 'Invalid ' + label);
  return value;
}

export function array(value, label) {
  if (!Array.isArray(value)) throw new ApiError(400, label + ' must be an array');
  return value;
}

export function date(value, label) {
  if ((typeof value !== 'string' || !value.trim()) && (typeof value !== 'number' || !Number.isFinite(value))) {
    throw new ApiError(400, 'Invalid ' + label);
  }
  const result = new Date(value);
  if (!Number.isFinite(result.getTime())) throw new ApiError(400, 'Invalid ' + label);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)) {
    const calendarDate = new Date(value.slice(0, 10) + 'T00:00:00Z');
    if (!Number.isFinite(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== value.slice(0, 10)) {
      throw new ApiError(400, 'Invalid ' + label);
    }
  }
  return result;
}

export function objectId(value, label) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw new ApiError(400, 'Invalid ' + label + ' ID');
  return value;
}

export function pagination(searchParams, defaultLimit) {
  const read = (key, fallback, maximum) => {
    const values = searchParams.getAll(key);
    if (!values.length) return fallback;
    if (values.length !== 1 || !/^\d+$/.test(values[0])) throw new ApiError(400, 'Invalid ' + key);
    const value = number(Number(values[0]), key, { min: 1, integer: true });
    if (!Number.isSafeInteger(value)) throw new ApiError(400, 'Invalid ' + key);
    // Keep the Phase 1 bounds for otherwise valid pagination requests.
    return Math.min(maximum, value);
  };
  const limit = read('limit', defaultLimit, 100);
  const page = read('page', 1, 100000);
  return { limit, page, skip: (page - 1) * limit };
}

export function paginationInfo({ limit, page, skip }, totalCount, count) {
  return { currentPage: page, totalPages: Math.ceil(totalCount / limit), totalCount, hasMore: skip + count < totalCount };
}
