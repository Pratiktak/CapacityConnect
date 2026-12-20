# Capacity Connect

Capacity Connect is a Node.js/Express backend for course delivery, trainer matching, enrollments, assessments, progress, certificates, notifications, and administration.

## Stack and structure

- Node.js 22, Express 5, Mongoose 9, MongoDB
- JWT cookies, `express-validator`, Multer, Cloudinary, Nodemailer
- `backend/src/controllers/` request handlers; `routes/` route wiring; `models/` schemas; `services/` business workflows; `validators/` request validation; `middleware/` auth/security
- `backend/test/` Node test suites; `backend/scripts/` migrations/index helpers; `scripts/` repository audit scripts

## Prerequisites and setup

Node 22 and MongoDB are required. MongoDB 5.0+ requires an AVX-capable CPU; MongoDB 4.4 is used by CI. From the repository root:

```bash
cd backend
cp .env.example .env
npm ci
npm start
```

Never put real credentials in `.env.example`. `backend/.gitignore` ignores `.env` and other `.env.*` files while allowing `.env.example`.

## Tests

```bash
cd backend
MONGO_TEST_URI='mongodb://127.0.0.1:27017/?directConnection=true' npm test
MONGO_TEST_REPLSET_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true' node --test test/integration/credentialOperationTransactions.test.js
```

Replica-set and fail-point tests require MongoDB started with `--setParameter enableTestCommands=1`. MongoDB 5.0+ also requires AVX. Tests enforce localhost-only URIs and use unique databases.

## Operational endpoints

- `GET /health` is a dependency-free liveness endpoint and returns JSON with `status: "ok"`.
- `PATCH /api/auth/change-password` is available to any authenticated user and is limited to 5 attempts per 15 minutes. It trims and validates `currentPassword`, `newPassword` (at least 8 characters), and `confirmPassword`. A wrong current password returns 400. A successful change invalidates all existing sessions, including the current cookie.

## First admin

Set `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `MONGODB_URI`, then run `node createAdmin.js` from `backend/`. The script normalizes the email before lookup/creation, so Gmail-style casing and dots are treated consistently with authentication.

## Environment variables

| Variable | Classification | Purpose |
|---|---|---|
| `MONGODB_URI`, `JWT_SECRET` | Required runtime | Database and JWT signing |
| `CLIENT_URL` | Required runtime | Exact CORS/email-link origin; comma-separated origins are supported |
| `JWT_EXPIRES_IN`, `NODE_ENV`, `PORT` | Optional runtime | Token lifetime, environment, HTTP port |
| `COOKIE_SECURE`, `COOKIE_SAME_SITE` | Optional runtime | Cookie security flags |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM` | Required runtime | SMTP delivery; `server.js` rejects startup if absent |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Required runtime | Cloudinary integration; `server.js` rejects startup if absent |
| `UPLOAD_MAX_FILE_SIZE_MB`, `DOCUMENT_UPLOAD_MAX_FILE_SIZE_MB` | Optional runtime | Upload limits; default 50 MB |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin setup only | `createAdmin.js` |
| `MONGO_TEST_URI`, `MONGO_TEST_REPLSET_URI` | Test-only | Local isolated MongoDB databases |
| `MIGRATION_CONFIRM` | Migration-only | Explicit migration confirmation |
