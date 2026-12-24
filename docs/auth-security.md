# Authentication security

The application uses its existing custom JWT authentication. No production data,
credentials, or environment files were changed during this work. The frontend
design and existing password hashes are unchanged.

## Configuration and compatibility

- Copy `.env.example` to an ignored `.env.local`. Configure MongoDB, a JWT secret
  generated from at least 32 random bytes, and SMTP credentials on the server.
  Missing, short, or placeholder JWT secrets fail closed. No secret has a fallback.
- Existing accounts and correctly signed, unexpired custom JWTs remain usable.
  An absent `authVersion` means zero. Optional fields are populated during normal
  authentication operations; no account backfill or data migration is needed.
  Security fields have no Mongoose defaults, preventing a save of an older account
  from restoring version zero over a concurrent password reset.
- Session JWTs contain an account ID, session purpose, version, unique ID, and
  timestamps. Only HS256 is accepted. Expiration is required and bounded to the
  existing 30-day session lifetime. Reset credentials cannot authenticate an API
  request.
- Logout revokes only the presented JWT in MongoDB and clears the cookie. A
  password reset increments the account's authentication version, invalidating
  all earlier sessions. Every protected request checks that the account exists,
  its version matches, and the session has not been revoked.
- Cookies are HttpOnly, SameSite=Lax, host-only, scoped to `/`, and Secure in
  production. Cookie removal uses the same attributes. API responses prohibit
  caching. API middleware rejects cross-origin browser mutations, including
  requests from sibling origins.
- `/api/auth/user` deliberately returns `{ user: null }` for anonymous visitors,
  as required by the existing authentication context. Other protected handlers
  require authentication before accessing resources.

## Password reset

The existing email -> six-digit code -> new password screens keep the same API
field names. Reset tokens are now opaque random credentials; clients already
treat them as strings. Previously issued insecure reset codes and reset JWTs must
be replaced by starting a new reset request.

Codes use Node.js `crypto.randomInt`, expire after 15 minutes, and are stored as
keyed SHA-256 digests. Each challenge allows five verification attempts, reserved
atomically before comparison. A successful verification atomically consumes the
code and creates a 256-bit reset credential with a separate 15-minute expiry.
Only its SHA-256 digest is stored. Updating the password, consuming the credential,
and invalidating previous sessions happen in one conditional database write.
Resending a code invalidates earlier codes and credentials. Reset attempts never
lock out normal sign-in or automatically sign the user in.

Public reset responses conceal unknown accounts, expired codes, exhausted attempts,
and delivery failures. Account lookup and SMTP delivery run through Next.js
`after()` after the request response, avoiding account-dependent SMTP response
timing. On Vercel this uses the supported serverless request lifetime. Custom
hosting must support Next.js `after`/`waitUntil`. Delivery is best effort, as in the
existing SMTP implementation; a terminated function requires requesting another
code. No durable email queue was added.

Login uses the same error and a bcrypt comparison for unknown accounts and wrong
passwords. Registration returns the same acknowledgement for new accounts,
existing emails/usernames, and duplicate insert races; the signup screen only
checks the success status. Password and account data are never returned by
registration. New passwords are limited to bcrypt's 72-byte input boundary;
existing login passwords retain their original comparison behavior.

## Persistent limits

`AuthRateLimit` stores atomic counters under HMAC-derived `_id` values. Limits
apply equally to known and unknown accounts and survive cold starts and multiple
instances. Persistence failures fail closed. Fixed windows allow a burst across
a window boundary.

| Operation | Per account or credential | Window |
| --- | --- | --- |
| Login | 10 | 15 minutes |
| Registration | 5 | 15 minutes |
| Reset request | 3, plus 1 per minute | 15 minutes |
| Code verification | 10, plus 5 attempts per challenge | 15 minutes |
| Password replacement | 10 per credential | 15 minutes |

Each operation also has a shared cap of 500 requests per 15-minute window. An
optional `AUTH_TRUSTED_IP_HEADER` enables 50 requests per IP per operation/window.
Set it only when the deployment ingress overwrites that header. Arbitrary
`X-Forwarded-For` values are not trusted by default. Account and global controls
work without an IP header. These conservative caps can affect availability under
heavy legitimate traffic; review them against deployment traffic before rollout.

`AuthRateLimit` and `RevokedSession` are new collections with built-in unique `_id`
keys and TTL indexes for cleanup. They require normal application read/write
permissions and permission to create their collections/indexes. Correctness does
not depend on TTL cleanup timing. No index changes to existing collections or
database migrations were executed. All test persistence is isolated and in memory;
MongoDB concurrency behavior is covered by conditional-query tests, not a live
database integration test.

## Route review and removals

Protected APIs reviewed: activities, calories and calorie details, favorites and
favorite removal, notes and note details, stats, workouts, profile, and session
lookup. Resource reads/writes use the verified account ID. Calorie updates now
allow only calculation fields, preventing ownership transfer or operator/path
injection. Error responses and protected-route logging omit database details and
personal data.
Password hashes and reset credentials are excluded from ordinary Mongoose reads;
login explicitly selects the password hash for credential comparison. Browser
authentication debug logs containing account data were removed.

The workout diagnostic endpoint exposed other users' workouts and had no callers.
It and the database diagnostic endpoint were removed after searching application
code and documentation for consumers. The disabled NextAuth catch-all route and
its `.new` copy had no active provider, hook, or consumer. Both were removed with
the unused `next-auth`, native `bcrypt`, and direct `cookie` dependencies. Active
password hashing continues to use `bcryptjs`. The local read-only database check
script remains because it is referenced by the troubleshooting workflow; it is
not a deployed HTTP endpoint.

## Verification

Final revision results: 49/49 tests passed, including 33 security tests. ESLint
passed with zero errors and eight existing frontend warnings. The production
build passed with `NODE_OPTIONS=--use-system-ca` to use this environment's trusted
certificates for Google Fonts. Twelve local production-server HTTP smoke checks
passed, covering unauthorized access, removed endpoints, cache headers, session
lookup, and same-origin/cross-origin mutations. Builds and smoke checks used dummy
credentials and an unreachable local database address. Live MongoDB and SMTP
integration were not exercised.

- `npm run test:security`: authentication, cookies, logout, CSRF, ownership,
  persistent counters, reset expiry, attempt caps, replay, concurrent submissions,
  generic responses, malformed inputs, and removed endpoint coverage.
- `npm test`: all regression tests, including existing notes, email, and database
  connection tests. The database tests mock the connection and never access real
  records; email tests mock delivery.
- `npm run lint`: ESLint directly, excluding generated build output. Existing
  frontend warnings are outside this security change.

The reset controls follow the [OWASP forgot-password guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
JWT verification uses the documented [jsonwebtoken verification options](https://github.com/auth0/node-jsonwebtoken#jwtverifytoken-secretorpublickey-options-callback).
Background email scheduling uses the documented [Next.js after API](https://nextjs.org/docs/app/api-reference/functions/after).

## File inventory

Modified:

- `.gitignore`
- `README.md`
- `eslint.config.mjs`
- `next.config.mjs`
- `package-lock.json`
- `package.json`
- `src/app/api/activities/route.js`
- `src/app/api/auth/login/route.js`
- `src/app/api/auth/logout/route.js`
- `src/app/api/auth/profile/route.js`
- `src/app/api/auth/register/route.js`
- `src/app/api/auth/reset-password/request/route.js`
- `src/app/api/auth/reset-password/reset/route.js`
- `src/app/api/auth/reset-password/verify/route.js`
- `src/app/api/auth/user/route.js`
- `src/app/api/calories/[id]/route.js`
- `src/app/api/calories/route.js`
- `src/app/api/favorites/[id]/route.js`
- `src/app/api/favorites/route.js`
- `src/app/api/notes/[id]/route.js`
- `src/app/api/notes/route.js`
- `src/app/api/stats/route.js`
- `src/app/api/workouts/route.js`
- `src/app/context/AuthContext.js`
- `src/lib/auth/auth.js`
- `src/lib/auth/jwt.js`
- `src/lib/db/models/User.js`

Added:

- `.env.example`
- `docs/auth-security.md`
- `src/lib/auth/config.js`
- `src/lib/auth/http.js`
- `src/lib/auth/passwordReset.js`
- `src/lib/auth/rateLimit.js`
- `src/lib/db/models/AuthRateLimit.js`
- `src/lib/db/models/RevokedSession.js`
- `src/middleware.js`
- `tests/auth-routes.test.js`
- `tests/auth.test.js`
- `tests/authorization.test.js`
- `tests/helpers/security.js`
- `tests/password-reset.test.js`

Removed:

- `src/app/api/auth/[...nextauth]/route.js`
- `src/app/api/auth/[...nextauth]/route.js.new`
- `src/app/api/debug/workouts/route.js`
- `src/app/api/test-db/route.js`
