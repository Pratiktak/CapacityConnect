# Capacity Connect: 6 phase prompts for GitHub Copilot

How to use: create a git branch (`git checkout -b backend-fixes`). Paste ONE phase at a time. Review the diff, test, commit, then start the next phase in a fresh chat. The rules in `.github/copilot-instructions.md` apply to every phase.

---

## PHASE 1: Critical bugs and missing auth pieces

Work only on this phase. First list a short checklist of what you find, then implement it.

**1. Check first, then add what is missing.** My routes should have these, but the current code may not:
- `auth.route.js`: `POST /resend-verification`, `POST /forgot-password`, `POST /reset-password`, plus rate limiters (`express-rate-limit`) on register, login, resend-verification and forgot-password.
- `trainee.routes.js`: `GET /courses` (published courses, with search and pagination) and `GET /courses/:courseId` (published course details).
- Forgot/reset password: same response whether or not the email exists.
- Password reset must invalidate all existing sessions: add `passwordChangedAt` to User and reject any JWT whose `iat` is earlier than it in `protectRoute` (compare in seconds).
- Verification and password-reset tokens: generate with `crypto.randomBytes`, store only the SHA-256 hash with `select: false`, set an expiry (verification 24h, reset 15 min), make them single-use (clear on success), and reject expired or already-used tokens.
- Never return either token in any API response or log it. The raw token appears only in the emailed link.
- Only one active token per user and purpose; issuing a new one replaces the old.

**2. Fix these bugs:**
- **Completion and certificates.** Replace the current "100% of published topics" logic with the completion rule in the instructions file. Add `isRequired` (default true) and `maxAttempts` (default 3) to the Assessment schema, allow them in create/validate. Put the completion calculation in one service function, call it after topic completion and after assessment submission, and call it again inside `generateCertificate` before issuing. Failed required assessments block completion.
- **Completed trainee access.** `traineeCourse.controller.js` only allows `status: "enrolled"`. Allow `enrolled` and `completed` everywhere for modules, topics, resources, assessments, attempts, progress.
- **Assessment attempts.** In `startAssessment`: enforce `dueDate`, enforce `maxAttempts`, reuse an existing in-progress attempt that has not expired instead of creating a new one, mark expired attempts as `expired`. In `submitAssessment`: enforce `dueDate` and duration; store `percentage`.
- **Cloudinary.** In `uploadToCloudinary.js` use a unique `public_id` (uuid + sanitized name), set `unique_filename`/`overwrite: false`, keep the original name as metadata, return `public_id`. Store `publicId` on LearningResource. Certificate PDFs must have a `.pdf` extension in the public ID. Keep the folders `capacity-connect/resources` and `capacity-connect/certificates`.
- **createAdmin.js** must normalize `ADMIN_EMAIL` with the same logic used by the `normalizeEmail()` validator (lowercase, Gmail dots removed) and check for an existing admin using the normalized email.
- **Enrollment lifecycle.** Add `rejected` to the Enrollment enum, add a `history` array, make admin reject set `rejected`, trainee cancel set `cancelled`. Add `PATCH /api/trainee/enrollments/:enrollmentId/cancel` (pending only). Re-request on a rejected or cancelled record reuses it. Keep the unique index. Define allowed transitions in one place.
- **Registration recovery.** If sending the verification email fails, keep the user, log the error, return success with a note that they can resend. Resend replaces the old token, is blocked for verified users, and responds the same either way.
- **Password rules.** Trim consistently in both `hashPassword` and `comparePassword`. Minimum length 8 in validator and schema.
- **createCourse** must accept and validate `startDate` and `endDate` (end after start).
- **Assessment `marks`** must default to 1 in the validator and controller if omitted.
- **Env.** Fix `JWT_EXPIRES_In` to `JWT_EXPIRES_IN` in code usage and create `backend/.env.example` (no secrets, `CLIENT_URL` name). Fail startup if required vars are missing. Add `backend/.gitignore` containing `.env` and `node_modules`.
- **Errors.** Add handling for malformed JSON in the global handler and a 404 handler. Controllers that catch their own errors must return 400 for invalid IDs, not 500.
- **Cleanup.** Remove the `crypto` npm dependency (use Node's built-in). Add `helmet`.

**Done when:** all changed files pass `node --check`, the server starts, and you list each bug with the file changed and how you verified it.

---

## PHASE 2: Profiles, credential verification, competencies and skills

Work only on this phase. Use the existing TrainerProfile and TraineeProfile models and extend them.

**Trainer profile** (`authorizeRoles("trainer")`):
- `GET /api/trainer/profile`, `PUT /api/trainer/profile` (phone, bio, industryExperience, teachingExperience, profile image).
- Sub-resources with POST / PATCH `/:id` / DELETE `/:id` under `/api/trainer/profile/`: `qualifications`, `skills`, `certificates`, `experience`.
- Credential documents: `POST /api/trainer/profile/documents` (multipart, `upload.single("file")`). Fields: title, documentType, issuingOrganization, issueDate, expiryDate, file. Store `publicId`, original filename, document metadata, `verificationStatus` (pending | verified | rejected, default pending), `verificationRemarks`, `verifiedAt`, `verifiedBy` and `uploadedAt`. Do not store or return a public delivery URL; generate a short-lived signed URL only when an authorized owner or admin requests it. Remove the existing `certificateUrl` field from the TrainerProfile certificates schema (or replace it with a reference to the document) so no public URL is kept anywhere. Upload to `capacity-connect/trainer-documents` as Cloudinary `type: "authenticated"`.
- `GET /api/trainer/profile/documents/:docId/url` returns a short-lived signed URL (e.g. `cloudinary.utils.private_download_url` with `expires_at`). Allowed: the trainer who owns the document and any admin. Everyone else (other trainers, trainees) gets 403. Add the equivalent admin route `GET /api/admin/trainers/:trainerId/documents/:docId/url`.
- Authenticated files must never be reachable through a plain public URL. Do not return or store a public delivery URL for them in any API response; expose only the `publicId` and the signed URL on request. Verify by opening the unsigned URL and confirming it fails.
- A trainer must never be able to set verification fields. Strip them from any body. Editing a verified document resets it to pending.
- Link each skill/certificate to an optional document so verified proof can be used in matching.

**Trainee profile** (`authorizeRoles("trainee")`): `GET/PUT /api/trainee/profile` (phone, bio, qualifications, skills, interests, workExperience, learning goals, profile image). A user can only touch their own profile; role is never editable.

**Admin:**
- `GET /api/admin/trainers/:trainerId/documents`
- `PATCH /api/admin/trainers/:trainerId/documents/:docId/verify` body `{ status: "verified" | "rejected", remarks }` (remarks required for rejected). Sets `verifiedAt` and `verifiedBy`.

**Competency and skill master data** (new models `Competency`, `Skill`; admin only; unique case-insensitive name; `status` active/inactive; search and pagination):
- `POST/GET /api/admin/competencies`, `GET/PUT/DELETE /api/admin/competencies/:competencyId`
- `POST/GET /api/admin/skills`, `GET/PUT/DELETE /api/admin/skills/:skillId`
- DELETE is blocked (409) if any requirement or profile references it; suggest deactivation instead.
- Optional `skill` and `competency` ObjectId on requirement skills so matching can use IDs, with the existing name matching as a fallback.

**Done when:** every route is mounted, validated and ownership-checked, and you list each route with method, path and role.

---

## PHASE 3: Trainer matching

Work only on `trainerMatching.service.js`, the requirement model/validator/controller and related models. Keep it rule-based. Do not add machine learning.

- Set schema defaults and create/update validators to 35/20/10/20/10/5 and keep the total-must-equal-100 check.
- Add mandatory flags to the requirement: `minimumCompetencyLevel` with `isMandatory`, `minimumIndustryExperienceMandatory`, `minimumTeachingExperienceMandatory`, `mandatoryCertifications`, `mandatoryQualifications` (keep the existing skill `isMandatory`).
- Evidence credit: for skills, qualifications and certificates linked to a document, verified = 100%, unverified/self-declared = 50%, rejected or expired = 0%. Expired certificates never count.
- Add category to the result and to `TrainerMatch`: Strong (>= 75), Partial (50 to 74), No Match (< 50). If any mandatory condition fails, cap at Partial regardless of score, and set `isEligible = false`.
- Improve the competency criterion so it reflects the trainer's level against the required level (Beginner, Intermediate, Advanced, Expert) instead of reusing the skill count.
- Return a clear `scoreBreakdown` and reasons the admin can read. Keep results saved in `TrainerMatch` and preserve `status` (shortlisted/selected/rejected) when recalculating.
- Throw `ApiError(404)` for a missing requirement. Block matching for `assigned` or `closed` requirements.
- Add `PATCH /api/admin/training-requirements/:requirementId/close` and allow closing only when no course is in progress.

Write unit tests for the scoring functions only (full match, partial, missing mandatory skill, unverified, expired, rejected, weight validation). Use Jest, no database needed.

**Done when:** the unit tests pass and a sample requirement produces a correct breakdown that you show me.

---

## PHASE 4: Admin users, course and enrollment management, trainer monitoring

Work only on this phase. Do not duplicate existing endpoints.

**Admin users** (admin only; search, pagination, filters role/accountStatus/approvalStatus/emailStatus):
- `GET /api/admin/users`, `GET /api/admin/trainees`, `GET /api/admin/users/:userId`
- `PATCH /api/admin/users/:userId/status` body `{ accountStatus: "active" | "suspended" }`. An admin cannot suspend themselves or the last active admin. Never expose password or token fields.
- Make `protectRoute` also block trainers whose `approvalStatus` is not `approved` from trainer routes.

**Admin courses and enrollments:**
- `GET /api/admin/courses` (filters status/trainer/requirement, pagination), `GET /api/admin/courses/:courseId`
- `PATCH /api/admin/courses/:courseId/unpublish` and `/archive` (with transition rules; archiving does not delete enrollments)
- `GET /api/admin/enrollments` (filters course/trainee/status, pagination), `GET /api/admin/enrollments/:enrollmentId`

**Trainer course content CRUD** (ownership enforced, validators added). Editing rules, applied exactly as written:
- Course details, modules, topics and assessments: full edit, delete, reorder and unpublish are allowed only while the course is `draft` or `rejected`.
- When the course is `submitted` or `approved`: no edits (trainer must wait for the admin decision).
- When the course is `published`: the trainer may only ADD new modules, topics, resources and assessments and fix text fields (title, description, objectives). Deleting, reordering or unpublishing published content is blocked (409) if any trainee has progress or attempts on it. Questions of an assessment cannot change once anyone has attempted it.
- Resources: the owner can add, edit metadata and archive at any time. To replace a file, archive the old resource and upload a new one (never overwrite a Cloudinary file in place). Hard delete is allowed only if the topic is unpublished or has no trainee progress, and it removes the Cloudinary file by its stored `publicId`.
- After any change to published required content, run the completion recalculation. Issued certificates are never changed or revoked by content edits.
Routes:
- `PATCH /api/trainer/my-courses/:courseId`, `DELETE` (drafts only)
- Modules: `PATCH/DELETE /my-courses/modules/:moduleId`, `PATCH .../unpublish`
- Topics: `PATCH/DELETE /my-courses/topics/:topicId`, `PATCH .../unpublish`
- Resources: `PATCH /my-courses/resources/:resourceId` (metadata only), the existing `PATCH /my-courses/resources/:resourceId/archive` (keep as is; this is the archive operation, allowed at any time), and `DELETE /my-courses/resources/:resourceId` (hard delete, separate from archive). DELETE never archives. It is allowed only under the safety condition above (topic unpublished or no trainee progress), otherwise it returns 409 and the trainer should archive instead. On success it removes the Cloudinary file by its stored `publicId`.
- Assessments: `PATCH/DELETE /my-courses/assessments/:assessmentId` (no edits to questions after anyone has attempted it), `PATCH .../unpublish`, `PATCH .../archive`
- Deleting or unpublishing something that trainees have already progressed through must be blocked or must trigger the completion recalculation. Do not break issued certificates.
- `submitCourse` must require at least one published module with at least one published topic.

**Trainer monitoring** (every route checks the trainer owns the course):
- `GET /api/trainer/my-courses/:courseId/enrollments`
- `GET /api/trainer/my-courses/:courseId/progress`
- `GET /api/trainer/my-courses/:courseId/assessments/:assessmentId/attempts`
- `GET /api/trainer/my-courses/:courseId/analytics` (enrolled, completed, average completion %, average score, pass rate; use aggregation)

**Trainee:**
- `GET /api/trainee/assessment-attempts/:attemptId` returns the result; show correct answers only after the due date has passed or the attempt limit is reached.

**Done when:** all routes are mounted and list each with method, path and role.

---

## PHASE 5: Notifications, certificates, feedback, announcements, homepage, reports

Work only on this phase.

**Notifications.** Create one small helper `notify(recipientIds, {title, message, type, relatedId})` in `services/notification.service.js` that skips suspended users and avoids duplicates (same recipient + type + relatedId). Use it for: trainer approved/rejected, trainer selected for a requirement, course approved/rejected/published, enrollment approved/rejected, certificate issued, new assessment published. Add `DELETE /api/notifications/:notificationId` (own only).

**Certificates.** ID rule: authenticated routes use the MongoDB `_id` (param `:id`); only the public verify route uses the human-readable code (`CC-...`), as it does today at `GET /api/certificates/verify/:certificateId`. Validate `:id` with `isMongoId()`.
- `GET /api/certificates/:id/download` (owner or admin; redirects to or streams the PDF)
- `GET /api/admin/certificates` (filters, pagination)
- `PATCH /api/admin/certificates/:id/revoke` body `{ reason }` Keep the record, add `revokedAt`, `revokedBy`, `revokeReason`. Public verification must show revoked.

**Feedback:** `GET /api/admin/feedback` (filters course/trainer/status/rating, pagination).

**Announcements:** `GET /api/announcements/:announcementId`, `PATCH /api/announcements/:announcementId` (draft only), `GET /api/announcements/admin/all` (draft, published, archived; admin only; define it before any `/:id` route).

**Achievements** (new model: title, description, imageUrl + publicId, status draft/published/archived, createdBy): admin-only `POST/PUT/DELETE /api/achievements`, `GET /api/achievements` and `GET /api/achievements/:achievementId` public for published only, admins see all. Optional image upload to Cloudinary.

**Public homepage:** `GET /api/public/home`, no auth. Return published non-expired announcements (targetAudience `all`), latest published courses (title, description, level, trainer name only), published achievements, and counts (courses, trainees, certificates issued). No emails or private data.

**Reports** (admin, date-range filter, pagination, aggregation):
- `GET /api/admin/reports/courses`, `/enrollments`, `/assessments`, `/completion`
- `GET /api/admin/trainees/:traineeId/performance`

**Done when:** all routes are mounted, validated and listed with method, path and role.

---

## PHASE 6: Security hardening, tests, documentation

Work only on this phase.

**Security review and fixes:**
- Helmet enabled; CORS limited to `CLIENT_URL` (support a comma-separated list); cookie `sameSite` and `secure` set correctly for production (`none` + `secure` if frontend and API are on different sites, `strict` or `lax` otherwise; make it configurable by env).
- Rate limits on auth routes; request body size limit. NoSQL injection: do NOT blindly strip `$` keys and do NOT enable Mongoose `sanitizeFilter` globally (both can break our own `$in`/`$or` filters). Instead, build every database filter explicitly in the controller/service from validated values (cast to String/Number/ObjectId/Date, enum-checked with express-validator). Never pass `req.body` or `req.query` objects straight into `find`, `findOne`, `update*` or `aggregate`. Audit existing controllers for this and fix any that do.
- Upload filter checks MIME type and file extension; limit upload size to what Cloudinary accepts on our plan (make it an env value).
- No stack traces or internal messages in production responses.
- Check no endpoint returns password, verification token or reset token fields.
- Confirm the database connection supports transactions (replica set) and note it in the docs.

**Tests (Jest + Supertest + mongodb-memory-server with `MongoMemoryReplSet`; never touch the real database).** Cover only the critical flows:
- Auth: register, verify, resend, login, reset password (old session rejected), suspended user, unapproved trainer.
- RBAC: trainee/trainer blocked from admin routes; trainer blocked from another trainer's course.
- Enrollment: request, duplicate, approve, reject, cancel, re-request.
- Assessment: start, reuse active attempt, attempt limit, due date, expiry, submit, duplicate submit.
- Completion and certificate: incomplete blocked, failed required assessment blocked, complete succeeds, duplicate blocked, revoked fails verification, completed trainee can still read content.
- Notifications: correct recipient and type, no duplicates.
- Uploads: same filename from two trainers gets different public IDs.

**Documentation:** rewrite `api.txt` (or `API.md`) to match only endpoints that actually exist: overview, folder structure, env variables, install/run, models and relationships, every endpoint (method, path, role, purpose, body/query, sample success and error), file upload rules, and the enrollment, completion/certificate, matching and notification workflows.

**Final report:** bugs fixed, routes added (method, path, role), models changed, dependencies added/removed, indexes or migrations (scripts only, not run), tests run with results, and anything not verified.
