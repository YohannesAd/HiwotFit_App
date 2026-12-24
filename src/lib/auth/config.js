// Validate lazily so builds never need access to deployment secrets.
export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32 ||
      /^(your[-_ ]|replace[-_ ]|change[-_ ]|<)/i.test(secret)) {
    throw new Error('JWT_SECRET must be configured with at least 32 random bytes.');
  }
  return secret;
}
