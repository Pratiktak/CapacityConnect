# Capacity Connect workflows

## Enrollment

`pending -> enrolled` is admin approval; `pending -> rejected` is admin rejection; a trainee may cancel only `pending`; rejected or cancelled records may be re-requested to `pending`; `enrolled -> completed` is produced by completion recalculation. Duplicate course/trainee enrollment is rejected.

## Completion and certificates

Completion requires every published topic to be completed and every published required assessment to have a passing valid attempt. Completion recalculation updates progress and enrollment status. Certificate generation requires completion, a completed enrollment, and 100% progress. A certificate record is permanent: duplicate generation returns 409, revoked certificates are never reissued, and recalculation does not modify issued certificates. Revocation preserves history and makes public verification report `revoked` without a download URL.

## Trainer matching

Default weights are competency 35, required skills 20, qualification 10, industry experience 20, teaching experience 10, and certification 5; they must total 100 (`backend/src/utils/scoringWeights.js`). Evidence percentage is calculated from matching profile documents and expiry/verification state (`backend/src/services/trainerMatching.service.js`). Mandatory skills, competency, industry experience, teaching experience, qualifications, and certifications contribute mandatory failures; eligibility requires no failures. Categories are `Strong Match` (score >=75), `Partial Match` (>=50), otherwise `No Match`.

## Notifications

Events include trainer approval/rejection, trainer selection, course approval/rejection/publication, enrollment approval/rejection/re-request, certificate issuance, and assessment publication. Deduplication uses recipient, type, related ID, and event with a partial unique index; suspended recipients are skipped and duplicate-key races are treated as already notified. Delivery is best effort after the business transition.

## Credential lifecycle and cleanup

Credential uploads create an operation reservation, upload an authenticated Cloudinary asset, persist the document, then complete the cleanup intent. Replacement uploads create a new asset and a cleanup task for the previous asset. Deletion removes the database document and queues Cloudinary deletion; failed cleanup remains retryable.

Timing values are source-derived:

- Credential operation lease: 5 minutes; maximum active operations: 3 (`backend/src/services/credentialOperation.service.js`).
- Credential transaction retries: 3 (`credentialOperation.service.js`).
- Cleanup grace/minimum asset age: 5 minutes (`backend/src/services/cloudinaryCleanup.service.js`).
- Cleanup processing lease: 10 minutes; retry backoff starts at 60 seconds and doubles, capped at 3600 seconds (`cloudinaryCleanup.service.js`).
- Cleanup worker sweep interval: 60 seconds; default batch limit: 20 (`cloudinaryCleanup.service.js`).

## Model relationships

```mermaid
erDiagram
  USER ||--o{ COURSE : creates
  USER ||--o{ ENROLLMENT : owns
  COURSE ||--o{ COURSE_MODULE : contains
  COURSE_MODULE ||--o{ COURSE_TOPIC : contains
  COURSE_TOPIC ||--o{ LEARNING_RESOURCE : contains
  COURSE ||--o{ ASSESSMENT : has
  ASSESSMENT ||--o{ ASSESSMENT_ATTEMPT : receives
  USER ||--o{ CERTIFICATE : earns
  COURSE ||--o{ CERTIFICATE : awards
  USER ||--o{ NOTIFICATION : receives
```
