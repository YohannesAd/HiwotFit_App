import { NextResponse } from 'next/server';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// Retain each endpoint's existing success payload and the shared { error } shape.
export function apiJson(data, status = 200) {
  return NextResponse.json(data, {
    status, headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' },
  });
}

export function apiError(error, fallback) {
  if (error instanceof ApiError) return apiJson({ error: error.message }, error.status);
  if (error instanceof SyntaxError) return apiJson({ error: 'Invalid JSON body' }, 400);
  if (['ValidationError', 'CastError', 'StrictModeError'].includes(error?.name)) {
    return apiJson({ error: 'Invalid request data' }, 400);
  }
  if (error?.code === 11000) return apiJson({ error: 'Unable to use these details' }, 409);
  const unavailable = error?.code === 'DB_UNAVAILABLE' || [
    'MongoNetworkError', 'MongoNetworkTimeoutError', 'MongoServerSelectionError',
    'MongooseServerSelectionError', 'MongoTopologyClosedError', 'MongoNotConnectedError',
  ].includes(error?.name) || (error?.name === 'MongooseError' && /buffering timed out/.test(error.message));
  // Never log exception objects, MongoDB queries, submitted values, or credentials.
  console.error(fallback, { type: unavailable ? 'database_unavailable' : 'unexpected_error' });
  return apiJson({ error: fallback }, unavailable ? 503 : 500);
}
