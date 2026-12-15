Capacity Connect backend: standing rules

Project
Capacity Connect is a competency-based training and LMS portal. Roles: admin, trainer, trainee (single organisation).
Stack: Node, Express 5, MongoDB Atlas, Mongoose 9, JWT in HTTP-only cookie (`token`), bcryptjs, Cloudinary, PDFKit, express-validator, Nodemailer.
Backend lives in backend/src (routes, controllers, models, validators, services, middleware, utils). This is an EXISTING project. Never rebuild it.

Rules for every task
1. Read the files you will touch before editing. Edit in place; do not rewrite whole files.
2. Reuse existing code: protectRoute, authorizeRoles, validate, ApiError, asyncHandler, uploadFile. Do not duplicate them.
3. Keep existing response shape: { success, message, data | <named key> }. Keep existing routes working.
4. Never commit, print or hardcode secrets. Never edit or overwrite backend/.env. Env var for the frontend URL is CLIENT_URL; keep that name.
5. Validate every ObjectId (400 on invalid), every body and every query. Use express-validator.
6. Business-rule failures return 400/403/404/409/422, never 500. Use ApiError and the global handler in app.js.
7. Every trainer route must check the trainer owns the course. Every trainee route must check enrollment or ownership.
7a. Build database filters explicitly from validated values. Never pass req.body or req.query objects directly into queries, and never blindly strip $ keys.

8. Never expose password hashes, tokens or other users' private data. Use .select().
9. Do not drop indexes or delete data. If a schema/index change is needed, write a migration script in backend/scripts/ and do not run it.
10. No fake data to make tests pass. Do not claim something works unless you ran it.
11. After each task: run node --check on changed files, start the server once, run tests if present, then list what changed and what you could NOT verify.
12. Work only on the phase I give you. Stop when it is done.

Fixed product decisions (do not change)

Trainer matching: rule-based weighted score out of 100. Default weights 35/20/10/20/10/5 (competency, skills, qualification, industry exp, teaching exp, certifications). Weights are stored per training requirement and must total 100.

Evidence credit: admin-verified = 100%, self-declared = 50%, rejected or expired = 0%.
Categories: Strong Match >= 75, Partial Match 50-74, No Match < 50. If any mandatory condition fails, cap at Partial Match.

Trainers create courses/modules/topics for a requirement assigned to them; admin approves and publishes.

Course completion = all published topics completed AND every published required assessment passed (best attempt) AND at least 1 published topic. Computed on the server only. Certificates already issued stay valid if content is added later.

Assessment: isRequired (default true), maxAttempts (default 3). One active attempt per trainee per assessment; reuse it.

Enrollment statuses: pending, enrolled, completed, rejected, cancelled. Keep the unique (course, trainee) index. A re-request reuses the same record, sets it back to pending and appends to a history array.

Trainer documents are stored as Cloudinary authenticated files and served only via short-lived signed URLs to the owner and admins.
Admin accounts can never be created through public registration.