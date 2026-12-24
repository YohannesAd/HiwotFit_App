import { NextResponse } from 'next/server';

export function middleware(request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return NextResponse.next();
  const origin = request.headers.get('origin');
  let sameOrigin = true;
  if (origin) {
    try {
      // NextURL normalizes loopback hostnames; the incoming Host preserves the
      // browser's actual origin. Browsers cannot override the Host header.
      const host = request.headers.get('host') || request.nextUrl.host;
      sameOrigin = origin === new URL(request.nextUrl.protocol + '//' + host).origin;
    } catch {
      sameOrigin = false;
    }
  }
  if (request.headers.get('sec-fetch-site') === 'cross-site' || !sameOrigin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.next();
}

export const config = { matcher: '/api/:path*' };
