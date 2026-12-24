import { NextResponse } from 'next/server';

export function authJson(data, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' },
  });
}

export function authError(error, message) {
  if (error instanceof SyntaxError) return authJson({ error: 'Invalid JSON body' }, 400);
  // Database and validation errors can contain passwords, tokens, or personal data.
  console.error(message);
  return authJson({ error: message }, 500);
}

export function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function validPassword(value, minimum = 6) {
  return typeof value === 'string' && value.length >= minimum && Buffer.byteLength(value) <= 72;
}

export function publicUser(user) {
  return {
    id: user._id.toString(), email: user.email, name: user.name,
    username: user.username, profilePicture: user.profilePicture || '',
  };
}
