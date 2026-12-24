# HiwotFit database review - Phase 3

## Scope and evidence

Work continued on refactor/codebase-cleanup with a clean starting working tree. Phase 1 authentication/security and Phase 2 API/backend improvements were reviewed and preserved. No production database connection, record inspection, migration, index build/removal, deployment, commit, push or merge was performed. Tests use mocked persistence, real Mongoose validation/query casting where applicable, and dummy configuration. No environment values or individual user information are included here.

The collection counts below are the findings supplied for this review. Their index counts agree with the model declarations plus each collection's implicit primary index. Counts alone do not verify index keys, uniqueness, collation, TTL options, stored BSON types, field completeness, duplicates or orphaned references. Those require a complete metadata/data audit.

| Collection | Reported documents | Reported indexes | Declared indexes plus implicit _id |
| --- | ---: | ---: | ---: |
| users | 19 | 3 | 3 |
| workoutsessions | 21 | 3 | 3 |
| caloriecalculations | 16 | 1 | 1 |
| notes | 15 | 4 | 4 |
| useractivities | 56 | 3 | 3 |

Two additional Phase 1 models, AuthRateLimit and RevokedSession, map to authratelimits and revokedsessions. They are not present in the supplied five-collection inventory. This review did not independently determine whether they are absent, in another environment, or simply omitted from that inventory. Verify them before rollout; do not assume their TTL indexes exist. A read-only Atlas connector discovery was attempted, but the connector reported that organization AI-client access is disabled; no Atlas metadata or records were reachable. An Atlas Organization Owner would need to enable that access for a connector-based live audit, or an operator can inspect the metadata manually.

## Models and relationships

| Model | Important fields and relationship | Compatibility decisions |
| --- | --- | --- |
| User | Unique username/email; hidden password/reset credentials; optional profile picture; favorite subdocuments; authVersion | Existing password hashes, accounts, favorite IDs and pictures remain intact. Missing authVersion still means zero; no default was added that could overwrite a concurrent password reset |
| WorkoutSession | Required userId ObjectId referencing User; timing, duration, calories, completed flag; optional exercise subdocuments | Empty exercise arrays remain valid session summaries. Embedded IDs and existing defaults remain; no historical exercises are inferred |
| CalorieCalculation | Required User ObjectId; original measurements and units; results snapshot; date and notes | All existing result fields remain, including legacy aliases/defaults. Stored legacy results are not recalculated on reads or notes-only edits |
| Note | Required User ObjectId; title/content, tags, embedded attachment IDs and file data, archive flag, timestamps, existing __v | Plain text, media tokens, legacy attachments and IDs remain readable. Omitted tags/attachments are retained during edits |
| UserActivity | Required User ObjectId; activityType; metadata; nullable relatedId/relatedType | relatedId now declares refPath:relatedType. Relationships remain soft references, not database foreign keys; deletion of a calculation need not erase its historical activity snapshot |
| AuthRateLimit | Required 64-character hex string _id, positive whole count, required Date expiresAt | Atomic bucket counters and persistent limits remain. The primary index supplies uniqueness; no additional duplicate unique index is declared |
| RevokedSession | Required 64-character hex string _id containing only a JWT digest; required Date expiresAt | Exact-session revocation and JWT expiry/version checks remain. Raw JWT credentials are not stored |

All four resource models retain owner ObjectId references and server-derived owner filters. The API never accepts a replacement owner from request data. Schema references do not enforce resource existence or ownership by themselves; existing protected routes and trusted primary-write results provide those checks. No populate-based cross-user reads or cascading deletions were introduced.

## Workout sessions: confirmed empty-array cause

The normal WorkoutLogger is opened from home and workout history. It initializes exercises to an empty array, renders session name, muscle group, duration, calories and notes, and offers no exercise inputs or exercise-state update. Its submission therefore always sends an empty array. workoutInput and the API retain exercise entries when they are actually supplied; the schema also stores them. The separate test-workout page contains an explicit non-empty sample payload, but it was not invoked during this work.

This code path explains the reported empty-array pattern; it does not prove the writer of each individual historical document. The user explicitly chose to keep the summary form and document the limitation. The form and its design were therefore left unchanged. Filling historical arrays from workout names, favorites or guesses would fabricate data and was not attempted.

Existing date, interval, finite/non-negative calorie and nested-exercise validation remains. The model now also requires stored duration to equal the rounded timestamp interval, matching the existing API's minute rounding. Sets/reps remain non-negative whole counts; weights/durations/calories are finite and non-negative. Empty arrays remain valid, and explicitly incomplete sessions no longer emit workout_completed events. Existing session-count statistics were not redefined.

## Calorie calculations

### Legacy fields and redundant properties

Older result payloads, including the existing sample client, omit bmr, tdee, activityCalories, maintenanceCalories and deficitInfo. Schema defaults do not backfill raw MongoDB documents. Hydrated legacy responses retain the existing numeric zero/string-empty compatibility values; a zero default is an unknown legacy value, not a recomputed metabolic estimate.

New results deliberately retain these redundancies for clients:

- maintenanceCalories and tdee contain the same rounded total estimate.
- calorieBurn remains the compatibility alias for activityCalories on new calculations.
- Historical calorieBurn values may have come from older writers with different meaning. They are returned unchanged; their meaning cannot be safely reconstructed from field names alone.
- bmr is the existing UI field name for the app's resting-energy estimate.

No field, default, embedded ID or legacy result was removed. Consolidating aliases or replacing unknown zeros with null requires an approved API/data compatibility plan.

### Server calculations and conversions

Previously the API validated client result types but trusted their values. A pure shared calculateCalories function now serves both the existing planner and server writes. Original weight/height values and units are stored unchanged; conversion happens only inside calculation. Pounds use 0.45359237 kg and inches use 2.54 cm. The existing feet/inches form already converts to TOTAL inches and sends heightUnit=inch; legacy numeric ft/in inputs retain the same total-inch convention. There was no confirmed double-conversion defect in the normal save path.

The implementation retains the existing Mifflin-St Jeor coefficients, activity factors, goal adjustment policy and macro policy. The previous carbohydrate adjustment repeated Math.round and could still exceed the target by rounding up. It now rounds down when necessary, keeping normal whole-gram macro totals within the calculated calorie budget. Non-finite/impossible measurement combinations are rejected.

Client-supplied result values are not authoritative. New measurements compute new results server-side. Results-only updates use owner-scoped stored measurements and match their snapshot in the conditional write, returning 409 if another write changed the measurements. Notes/date-only edits preserve the historical result snapshot. No automatic recalculation/backfill of the 16 existing records was performed.

The shared formula uses the published simplified [Mifflin-St Jeor equation](https://ajcn.nutrition.org/article/S0002-9165%2823%2916698-6/fulltext) and [NIST conversion factors](https://www.nist.gov/system/files/documents/2017/04/28/hb44-15-web-final.pdf). This validates software arithmetic and unit handling, not clinical suitability of the app's existing activity/goal policy for every population. No new nutrition policy was introduced.

## Base64 media and compatibility

Current new-note uploads store images in content tokens, without adding attachments. Legacy files may also reside in attachments. The existing detail view supports both representations, so the same bytes can be stored twice when both fields contain a copy. No record samples were provided to count actual historical duplicates. Existing copies were not deleted or merged.

New-write policy:

| Data | Supported new types | Limit |
| --- | --- | --- |
| Embedded note picture | JPEG, PNG, GIF, WebP, AVIF | 2 MiB decoded per picture |
| Attachment | The same images, PDF, UTF-8 plain text | 2 MiB decoded per file |
| Profile picture | The same image types; empty string still removes a picture | 1 MiB decoded |
| Note plus attachment payload | Existing structure | 4 MiB JSON total |

Validation checks canonical Base64, actual decoded size, format signatures, and attachment type/size claims. New copies of the same image in both content and attachments are rejected instead of silently discarding either copy. Repeated pictures intentionally inserted at separate content positions remain supported. These checks are not full image decoding, PDF safety analysis or malware scanning.

Unchanged legacy tokens and attachments can be retained only after loading the owned note and comparing stored values. Unsupported/oversized historical content is not treated as permission to upload a new unsupported file. An attachment ID alone cannot bypass validation. A legacy profile picture is accepted only if its exact value already exists on the authenticated account. Conditional image/version predicates prevent concurrent writes from restoring stale media. Note edits use the existing __v plus timestamp snapshot and increment the version; no new version field or migration was introduced.

Existing legacy videos, Office files, unusual pictures and duplicates remain accessible on detail reads. Very large legacy edits can still exceed hosting limits, and malformed structural metadata can still require a separately approved repair workflow. No files are truncated, reconstructed, recompressed or moved to an external service.

Vercel documents a [default 4.5 MB function payload limit](https://vercel.com/docs/errors/function_payload_too_large). Base64 adds approximately one-third to binary size, so decoded-file limits and the full JSON budget are separate checks. This phase retains MongoDB Atlas/Vercel free tiers and adds no paid storage or services.

## Projections, aggregation and connection reuse

- General session verification now selects only identity fields and authVersion, omitting profile bytes. The existing session endpoint explicitly includes the picture needed by the navbar/profile flow. Login/profile responses still retain their pictures. Revocation/version validation and cookie configuration are unchanged.
- Note lists retrieve attachment metadata, not fileData. The current list only needs attachment counts/metadata; detail/edit/download routes retain the complete files under owner checks.
- Inline image Base64 is embedded inside the single content string. The existing list's preview still requires that content field. Avoiding those bytes entirely needs an approved summary/storage-format change; this phase does not silently change the format or migrate records.
- The existing statistics aggregation still uses four data queries, excluding unchanged authentication checks. A projection before its facet removes unused notes/exercises from intermediate documents. Narrow favorite/count projections remain in place.
- Activity pages now use a narrow projection and lean results, preserving stored metadata and normalizing missing optional links to null. Owner filtering, pagination caps, activity-type filtering and stable sorting remain.
- Full calorie/note resource reads still use Mongoose hydration where needed for legacy defaults. Unbounded legacy lists remain a scaling limitation rather than receiving an incompatible response redesign.
- The global warm connection and in-flight promise cache, retry after failed initial connection, transient reconnect behavior and existing server-selection timeout remain. There is no disconnect-per-request or extra pool provisioning.

## User activities

The empty fieldsUpdated arrays have a confirmed model cause: Mongoose gives array paths an implicit empty-array default, even for workout/favorite/calorie metadata. That field now defaults to undefined. New unrelated events omit it; old explicitly stored arrays remain readable and are not rewritten.

New create/save validation is event-specific:

| Type | Related model | Required metadata |
| --- | --- | --- |
| workout_completed | WorkoutSession | workoutName, primaryMuscleGroup, duration, caloriesBurned, exerciseCount |
| favorite_added / favorite_removed | No catalog document reference | exerciseTitle, exerciseCategory |
| calorie_calculation_created / updated | CalorieCalculation | calorieNeed, goal |
| profile_updated | User, matching owner | Non-empty fieldsUpdated drawn from name/username/profilePicture |
| account_created | User, matching owner | No additional metadata |

Incompatible links, missing required values, metadata from another event type, invalid counts or unsupported enums fail write validation. Existing history is not validated or modified just by reading it. Some enum values have no current producer; this phase does not add new event features. Direct administrative updates still need validation discipline because Mongoose document hooks are not database foreign-key constraints.

Immutable workout/calculation creation events now derive a deterministic ObjectId-shaped _id from owner/type/related ID. Retry attempts for the same new event meet the existing unique primary index and are acknowledged without a second insertion. This introduces no additional index. Favorite mutations retain Phase 2 atomic duplicate prevention; a later remove/re-add is distinct history. Other repeatable event types are not deduplicated solely by their owner/resource.

Historical random-ID events are not scanned, rewritten or deleted. Retrying a primary POST can still create a new resource and therefore a different creation event; full request idempotency would need a separate protocol decision. Feed insertion remains best effort after the successful primary mutation. Its failure logs contain no payload or user information.

## Index review

Expected core definitions (the reported counts do not prove their exact live options):

| Collection | Expected indexes |
| --- | --- |
| users | Implicit unique _id; unique username; unique email |
| workoutsessions | _id; userId/createdAt descending; userId/primaryMuscleGroup |
| caloriecalculations | _id only |
| notes | _id; userId/createdAt descending; userId/updatedAt descending; userId/isArchived/createdAt descending |
| useractivities | _id; userId/createdAt descending; userId/activityType/createdAt descending |
| authratelimits | Implicit unique string _id; expiresAt ascending with expireAfterSeconds:0 |
| revokedsessions | Implicit unique string _id; expiresAt ascending with expireAfterSeconds:0 |

No indexes were created, removed, synchronized or newly declared on core collections. No index is proposed for removal solely because usage is zero. These collections are small; counts are not evidence of a current performance bottleneck. Index statistics can reset and must be interpreted against representative workload and uptime.

After manual approval and explain-plan review, one calorie index on userId:1,date:-1,_id:-1 would support owner lists, latest-calculation sorting and owner-prefix counts. It subsumes the proposed userId/date prefix; do not create both reflexively. Existing owner/date indexes may need a sort for the _id tiebreaker. Additional sort-covering indexes on notes/workouts/activities should be justified by measurements, not added automatically. Review actual use of overlapping note indexes and the workout muscle index before considering any removal.

A reset-token hash lookup index remains an optional separately approved improvement from Phase 2. It is not a TTL index on users. Never add TTL to User reset-password date fields: MongoDB TTL deletes whole documents, which would delete accounts.

### Automatic DDL is disabled

The connection explicitly uses autoIndex:false and autoCreate:false in every environment. Mongoose [otherwise initializes declared indexes automatically](https://mongoosejs.com/docs/guide.html). Schema declarations are retained as documentation/testable expectations; no createIndexes/syncIndexes/index-management startup routine was added.

MongoDB may still implicitly create a missing collection and its mandatory primary index on a normal first write. Therefore, provision/verify required collections manually before rollout rather than depending on first-write creation. Missing TTL indexes do not bypass JWT expiry, revoked-session expiry checks or bucket-key limits, but expired records will accumulate and consume free-tier storage.

## Manual actions - proposals, not executed

1. Confirm the intended Atlas database and inspect complete index specifications, especially unique username/email and the two temporary security collections. Do not publish connection details or record contents.
2. Before deployment, manually approve and provision/verify authratelimits and revokedsessions and their TTL indexes if absent. Enabling TTL can delete expired temporary records; review that effect before approval. Never apply these TTL changes to any core collection.
3. Consider the calorie owner/date index only after reviewing actual query plans and approving its storage/build cost. Leave other indexes intact pending evidence.
4. Complete a read-only BSON-type/field-presence/size/orphan/duplicate audit when database access is available, returning aggregate counts rather than user information. The supplied inventory cannot establish those details. The Atlas connector currently requires an Organization Owner to enable AI-client access; no access settings were changed.
5. Do not backfill exercise arrays, recompute historical calorie snapshots, remove media copies, or normalize legacy activity arrays without a reviewed backup, compatibility plan and separate migration approval.

The following mongosh examples are reviewable manual proposals only. Select the intended database yourself; none were run:

~~~js
// Read-only metadata inspection (no credentials or document bodies).
db.users.getIndexes();
db.caloriecalculations.getIndexes();
db.authratelimits.getIndexes();
db.revokedsessions.getIndexes();

// ONLY AFTER APPROVAL, and only create collections that are actually absent:
db.createCollection('authratelimits');
db.createCollection('revokedsessions');
// If absent, add the expected absolute-date TTL indexes:
db.authratelimits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expiresAt_1' });
db.revokedsessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expiresAt_1' });

// OPTIONAL, separately approved performance index:
db.caloriecalculations.createIndex({ userId: 1, date: -1, _id: -1 }, { name: 'userId_1_date_-1__id_-1' });
~~~

If an existing index has different TTL/options, stop and review rather than dropping or replacing it automatically. Each temporary collection's unique primary index is implicit; a redundant extra unique _id index is unnecessary. [TTL deletion can lag expiry](https://www.mongodb.com/docs/manual/core/index-ttl/); correctness must continue to use the application's timestamps and key predicates.

## Verification and remaining limitations

The 85-test baseline remains. The final suite passes 111/111 tests, including 26 additions and all previous security/backend checks. Added coverage includes server-derived calculations, exact unit conversions, legacy result reads and metadata-only edits, source-data races, complete/incomplete workout events and supplied exercises, Base64/type/signature/size validation, duplicate media copies, legacy file retention, note/profile races, activity relationships/defaults/retries, index declarations, automatic-DDL flags, and actual Mongoose read projections.

ESLint passes with zero errors and the same eight pre-existing frontend hook/image warnings. The production build passes with 104 generated pages. Ten local production-server HTTP smoke checks also pass: protected routes, unauthenticated session response, malformed login input, cross-origin mutation rejection, and the public calorie planner. The local build used NODE_OPTIONS=--use-system-ca and dummy database/JWT/SMTP configuration, retaining TLS verification. No secrets were changed. No new dependencies, environment variables or external services are required; manual database provisioning is the deployment requirement described above.

Tests use mocked I/O and real Mongoose schemas/query casting. They do not certify live Atlas index definitions, real server aggregation execution, live SMTP, load behavior, image decode validity or malware safety. Header signatures and arithmetic tests have the limits described above. No real production image or exercise document was inspected, reconstructed or altered.

The summary-only workout limitation is intentionally retained by the user's explicit decision. Other remaining limits include large inline content/list responses, unsupported or oversized legacy edits requiring a separate workflow, soft references after deletion, and best-effort feed writes. Addressing these with new UI features, API/storage redesign, historical cleanup or paid services was outside this phase.

## File inventory

Modified files (22):

- `src/app/api/activities/route.js`
- `src/app/api/auth/profile/route.js`
- `src/app/api/auth/user/route.js`
- `src/app/api/calories/[id]/route.js`
- `src/app/api/notes/[id]/route.js`
- `src/app/api/notes/route.js`
- `src/app/api/workouts/route.js`
- `src/app/features/calories/calorie_result/page.js`
- `src/lib/auth/jwt.js`
- `src/lib/db/connect.js`
- `src/lib/db/models/AuthRateLimit.js`
- `src/lib/db/models/RevokedSession.js`
- `src/lib/db/models/UserActivity.js`
- `src/lib/db/models/WorkoutSession.js`
- `src/lib/services/activities.js`
- `src/lib/services/stats.js`
- `src/lib/validation/resources.js`
- `tests/backend-stats.test.js`
- `tests/backend-validation.test.js`
- `tests/db-connect.test.js`
- `tests/helpers/security.js`
- `tests/notes-api.test.js`

Added files (6):

- `docs/database.md`
- `src/lib/calories/calculate.js`
- `src/lib/media/validation.js`
- `tests/database-calories.test.js`
- `tests/database-media.test.js`
- `tests/database-models.test.js`

No files were removed. Dependency manifests, lockfile, environment files, styles and WorkoutLogger were unchanged. The only frontend change shares the calorie arithmetic with server writes; its JSX/design remains intact.
