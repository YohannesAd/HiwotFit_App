# Phase 2: backend, API and database refactoring

## Scope and compatibility

Implemented on the existing refactor/codebase-cleanup branch after a clean working-tree check. The baseline contained 49 passing tests. No frontend files, dependencies, environment values, production database records, indexes, or migrations were changed. No commit, push, merge, or deployment was performed.

Phase 1 JWT signing/verification, cookie settings, session revocation, CSRF middleware, account ownership, reset-token consumption, attempt limits, persistent rate limits, and generic account responses remain in place. Authentication routes received the shared JSON-object boundary; their authentication policy was not reimplemented. The existing Phase 1 regression tests remain part of the full suite.

Success response contracts are preserved: notes and calorie collection reads return arrays; workout and activity reads return their existing collection/pagination objects; resource writes, favorites, statistics, authentication and contact retain their established fields and messages. Mongoose hydration is deliberately retained for full resource responses, including the latest calorie calculation, so older records retain their existing serialization defaults. Lean reads are restricted to internal projections and atomic favorite results.

## Problems identified and corrected

| Area | Before | Result |
| --- | --- | --- |
| JSON parsing | Several routes treated null/scalar/array bodies or malformed JSON as server failures | A shared plain-object JSON boundary rejects them with 400 before resource persistence |
| Field validation | Presence checks allowed invalid dates, nested objects, arrays, numeric coercions and unsupported enums to reach MongoDB | Pure resource normalizers check fields before database work; model validators provide a second boundary |
| Pagination | parseInt accepted partial strings and ambiguous repeated parameters | Strict positive integer parsing, duplicate rejection, and the existing limit/page caps |
| Resource IDs | ObjectId checks differed across routes | Shared 24-character hexadecimal string validation; exercise IDs remain application strings |
| Error handling | Ad hoc catches classified database and client failures inconsistently | Shared safe JSON/error helpers, no submitted values or exception objects in logs |
| Favorites | Read/mutate/save sequences could duplicate entries or overwrite concurrent array changes | Owner-scoped atomic conditional push and pull, validators enabled, matching-element projections |
| Partial writes | Activity insertion failure returned 500 after a successful primary write | Primary success is returned; auxiliary feed failure is logged without prompting duplicate retries |
| Statistics | Eleven data queries, repeated workout scans, all workout timestamps transferred | Four independent data queries, one owner-scoped workout aggregation, distinct calendar days |
| Calendar calculations | Week calculation mutated the date used for month boundaries; week began at the current clock time | Independent midnight week/month boundaries and calendar-day streak calculations |
| Model alignment | Separate enum copies and an email regex rejecting standard aliases/long TLDs | Shared domain constants and email normalization/pattern |
| Contact | Composition, validation and transport mixed together; HTML/user details logged directly | Focused contact service, escaped HTML values, safe error handling, no personal submission logging |
| Route exports | Unused activity-creation function exported from a route module | Activity writes live in a focused shared service; route exports contain HTTP handlers |

## Backend organization

- src/lib/api/http.js owns no-store JSON responses, safe public errors, and failure classification. It does not wrap successful responses in a new envelope.
- src/lib/api/validation.js owns JSON-object parsing, primitive checks, ObjectIds, dates, and pagination. Existing valid decimal-string numeric inputs still normalize to numbers; empty/boolean/array/hexadecimal/non-finite coercions are rejected.
- src/lib/validation/resources.js normalizes notes, workouts, calorie calculations and favorites. It preserves media content, legacy calorie fields, and existing attachment IDs/timestamps. Updates still whitelist writable fields and never accept ownership fields.
- src/lib/services/favorites.js owns conditional array mutations and their activity events. src/lib/services/stats.js owns aggregation and date/streak calculations. src/lib/services/contact.js owns email composition and delivery delegation.
- src/lib/services/activities.js centralizes auxiliary feed writes and their failure semantics. The verified owner ID is applied after activity data, so it cannot be overridden.
- src/lib/domain/constants.js and src/lib/email/address.js are shared by API validation and persistence. They do not depend on route handlers.
- Simple note/calorie CRUD queries remain explicit in their routes. No repository framework, dependency-injection container, transaction layer, new dependency, or generic CRUD factory was added.
- src/lib/auth/http.js retains its existing public exports as a compatibility facade over shared transport helpers and email normalization.

## HTTP behavior

| Condition | Status / behavior |
| --- | --- |
| Malformed JSON, wrong body shape, invalid fields, ID or query parameters | 400 with an error string |
| Missing/invalid authentication on protected resources | 401 before resource access |
| Missing resource or another user's resource | 404 using owner-scoped queries |
| Unexpected duplicate-key conflict | 409 with a generic message |
| Database connection, topology, network or buffering outage | 503 with a generic endpoint message |
| Unexpected application failure | 500 with a generic endpoint message |
| Created note, workout or calculation | Existing 201 success payload |
| Repeated favorite addition | Existing 200 acknowledgement, no duplicate event |
| Registration duplicate, reset request throttling and reset verification failures | Existing Phase 1 privacy-preserving responses, intentionally retained |

All application-generated API responses use no-store headers. Schema/cast errors do not expose field values, query text, credentials, database names or stacks. Unexpected failures log a fixed operation message and a bounded classification. Expected validation failures are not logged as server errors.

## Database and concurrency review

Favorites use an account-ID predicate plus the exercise ID in the same atomic update. The add predicate rejects an already-present exercise before pushing; removal pulls matching entries and obtains pre-update details for the feed. Neither operation saves a stale user document or modifies authVersion. Driver-level Mongoose tests verify casting, owner predicates, projections, update operators, return-document mode and validators.

Statistics previously issued eleven data queries: a user read, six workout count/aggregate queries, two calorie queries, recent workouts, and all streak timestamps. The new implementation issues four in parallel: a narrow favorite-count input, one workout facet aggregation, the calorie count, and the hydrated latest calculation. Unchanged JWT/session checks are excluded from these counts. The workout pipeline starts with the owner match and derives totals, weekly/monthly counts, muscle groups, five recent workouts and distinct days. The server does not download every workout timestamp to calculate a streak. This is a query-count improvement, not a measured production latency claim.

Workout/activity page reads and counts run in parallel, and tied timestamps have an _id sort tiebreaker. Full note/calorie responses remain unpaginated to preserve their clients and contracts. Full resource hydration is retained where removing defaults could alter legacy responses; internal favorite/count projections use lean results.

Schema write-time validation now rejects non-finite calculation metrics, invalid workout counts/weights/durations/calories, reversed workout timing, and negative/fractional attachment sizes. Existing content validation, unique account fields, defaults and sensitive select:false fields are preserved. Existing malformed records are not backfilled or rewritten; new validation can reject an attempt to resave malformed legacy values.

### Connection caching

The global successful connection and in-flight promise remain shared by hot reloads and warm Vercel invocations. Failed initial connections clear both cached values and can be retried. Concurrent failures share the same rejection. The existing 10-second server-selection timeout remains unchanged.

An established pool remains cached during transient disconnected/connecting states. Mongoose's MongoDB driver handles reconnects; checking readyState=0 and calling connect again can create another client during a topology outage. No connection is closed at the end of a request. Warm-instance caching is not cross-instance pooling, and pool sizes were not changed without traffic measurements. Connection failures are tagged for safe 503 handling, including failures from queries on already-cached connections.

### Index review: recommendations only

No index definitions were added, removed or synchronized, and no migration command was run. Existing account unique indexes, session/rate-limit TTL indexes, note owner/date/archive indexes, workout owner/date/muscle indexes, and activity owner/type/date indexes remain declared.

| Collection | Finding / proposal requiring separate approval and measurement |
| --- | --- |
| CalorieCalculation | No owner/date compound index is declared. Consider userId:1, date:-1, _id:-1 for lists/latest calculations and the owner prefix for counts |
| WorkoutSession | Existing userId/createdAt index supports owner filtering. Consider extending sort coverage with _id after reviewing explain plans |
| UserActivity | Existing owner/date and owner/type/date indexes support filters. Consider _id tiebreaker coverage after profiling |
| Note | Existing owner/archive/date compound index matches active-note filtering. Review _id sort coverage and actual usage of overlapping indexes before adding or dropping any |
| User | Reset credential hash lookup currently has no dedicated index. Consider a sparse hash lookup index only as a separately approved database change |

The stable _id tiebreaker may require an additional sort with current indexes. Query plans, collection sizes, index usage and latency were not measured against production; approvals and representative staging measurements are required before index rollout.

## Automated testing

The complete suite retains all baseline security, notes, content, email and connection regressions. New tests cover JSON boundaries across all JSON mutation endpoints, pagination metadata and sorting, nested validation, malformed IDs, generic error mapping, lost-feed writes, primary failures, concurrent favorites across separate handler instances, real Mongoose update casting/validation, legacy response defaults, schema enums, date/month/year/leap/DST edges, statistics data-query counts, warm connection sharing, transient outages and retry after a failed initial connection.

Persistence and email I/O are isolated. Schema and query-casting tests use real Mongoose models with mocked collection-driver calls; concurrency tests use shared in-memory persistence. No environment file is loaded by the tests, and no production record or live SMTP message is accessed. These tests do not substitute for executing aggregation pipelines and load tests against an isolated MongoDB deployment.

Final suite: 85/85 tests passed (36 added beyond the 49-test baseline), including all 33 Phase 1 security tests. The focused backend/database run passed 39/39 tests. ESLint passed with zero errors and eight existing frontend warnings. The production build completed with 104 pages using the system CA trust setting. Seventeen local production-server HTTP smoke checks passed: protected-route authentication/cache headers, malformed public/auth bodies, removed endpoints, CSRF, and a safe 503 response during an intentionally unreachable local database connection. Build/smoke processes used dummy credentials, blank SMTP credentials, and an unreachable loopback database URI. No live database or email provider was used.

## Remaining limits and deployment requirements

- No new environment variables, dependencies or migrations are required. Existing Phase 1 MongoDB, JWT and SMTP configuration remains required and unchanged.
- Production builds in this workstation environment use NODE_OPTIONS=--use-system-ca so Google Fonts can use the system trust store. TLS verification is retained; no frontend font or design changes were made.
- Calendar statistics use the server timezone, preserving deployment semantics (normally UTC on Vercel). They do not infer each browser's timezone.
- Activity entries remain best effort and can be lost after a primary write. No durable queue, transaction or outbox was added. Primary mutations themselves do not provide client-generated retry idempotency keys.
- Separate dashboard reads and pagination counts are not a transactional snapshot under concurrent writes.
- Full note/calorie lists, embedded media and offset pagination can still be expensive for large accounts. Changing those contracts needs a separately planned client/API change.
- Live MongoDB/SMTP integration, explain plans, execution of the new aggregation against a real server, and production traffic/load behavior were not exercised.
- Existing frontend hook/image lint warnings remain outside this backend-only scope.

Implementation references: [Mongoose atomic findOneAndUpdate](https://mongoosejs.com/docs/tutorials/findoneandupdate.html), [Mongoose update validation](https://mongoosejs.com/docs/validation.html), [MongoDB facet index behavior](https://www.mongodb.com/docs/manual/reference/operator/aggregation/facet/), and [MongoDB dateToString timezone behavior](https://www.mongodb.com/docs/manual/reference/operator/aggregation/datetostring/).

## Complete file inventory

Modified:

- src/app/api/activities/route.js
- src/app/api/auth/login/route.js
- src/app/api/auth/profile/route.js
- src/app/api/auth/register/route.js
- src/app/api/auth/reset-password/request/route.js
- src/app/api/auth/reset-password/reset/route.js
- src/app/api/auth/reset-password/verify/route.js
- src/app/api/calories/[id]/route.js
- src/app/api/calories/route.js
- src/app/api/contact/route.js
- src/app/api/favorites/[id]/route.js
- src/app/api/favorites/route.js
- src/app/api/notes/[id]/route.js
- src/app/api/notes/route.js
- src/app/api/stats/route.js
- src/app/api/workouts/route.js
- src/lib/auth/http.js
- src/lib/db/connect.js
- src/lib/db/models/CalorieCalculation.js
- src/lib/db/models/Note.js
- src/lib/db/models/User.js
- src/lib/db/models/UserActivity.js
- src/lib/db/models/WorkoutSession.js
- tests/authorization.test.js
- tests/contact-api.test.js
- tests/db-connect.test.js
- tests/helpers/security.js
- tests/notes-api.test.js

Added:

- docs/backend-refactoring.md
- src/lib/api/http.js
- src/lib/api/validation.js
- src/lib/db/validators.js
- src/lib/domain/constants.js
- src/lib/email/address.js
- src/lib/services/activities.js
- src/lib/services/contact.js
- src/lib/services/favorites.js
- src/lib/services/stats.js
- src/lib/validation/resources.js
- tests/backend-api.test.js
- tests/backend-database.test.js
- tests/backend-stats.test.js
- tests/backend-validation.test.js
- tests/helpers/backend.js
