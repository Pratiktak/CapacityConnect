# Route audit

Generated mechanically from the mounted route modules with:

```bash
node scripts/list-routes.js
```

The command prints one complete row per method/path, including middleware names. In the current checkout it audits 178 route-module declarations plus the three routes declared directly in `src/app.js`: `GET /health`, `GET /api/public/home`, and `GET /`, for a total of 181. It does not load `app.js`, connect to MongoDB, start a server, send email, or call Cloudinary. The route modules are loaded directly with the same mount prefixes used by `app.js`.

## Row fields

| Method | Full path | Role | protectRoute | Ownership check | ObjectId validation | Notes |
|---|---|---|---|---|---|---|
| *(all rows)* | *(printed by `scripts/list-routes.js`)* | Derived from `authorizeRoles.allowedRoles` | Derived from middleware stack | Verified in the controller/service; see gap list | Derived from validators or controller checks | Middleware names are printed mechanically |

## Authorization and ownership verification

The route inventory must be read with controller enforcement. Representative ownership checks are:

| Route family | Enforcement location | Result |
|---|---|---|
| Trainer course/content CRUD | `src/controllers/course.controller.js`, `courseModule.controller.js`, `courseTopic.controller.js`, `learningResource.controller.js`, and `assessment.controller.js` query by course/trainer or resolve the owning course | PASS |
| Trainer monitoring | `src/controllers/trainerMonitoring.controller.js` resolves the course with `trainer: req.user._id` | PASS |
| Trainee enrollments | `src/controllers/enrollment.controller.js` filters by `trainee: req.user._id` | PASS |
| Trainee attempts/results | `src/controllers/assessmentAttempt.controller.js` filters attempts by `trainee: req.user._id` | PASS |
| Certificates | `src/controllers/certificate.controller.js` compares certificate trainee to `req.user._id` before URL generation | PASS |
| Notifications | `src/controllers/notification.controller.js` filters recipient by `req.user._id` | PASS |

The authentication route `PATCH /api/auth/change-password` is protected, rate-limited to five attempts per fifteen minutes, validates trimmed passwords, and invalidates prior sessions after a successful change.

## Alias routes

Trainer content aliases are intentional. Each pair shares the same middleware chain and controller handler:

| Canonical/alias pair | Shared handler |
|---|---|
| `/api/trainer/modules/:moduleId` and `/api/trainer/my-courses/modules/:moduleId` | `updateTrainerModule`, `deleteTrainerModule`, `reorderTrainerModule`, `unpublishTrainerModule` |
| `/api/trainer/topics/:topicId` and `/api/trainer/my-courses/topics/:topicId` | `updateTrainerTopic`, `deleteTrainerTopic`, `reorderTrainerTopic`, `unpublishTrainerTopic` |
| `/api/trainer/resources/:resourceId` and `/api/trainer/my-courses/resources/:resourceId` | `updateTrainerResource`, `deleteTrainerResource` |
| `/api/trainer/assessments/:assessmentId` and `/api/trainer/my-courses/assessments/:assessmentId` | `updateTrainerAssessment`, `deleteTrainerAssessment`, `unpublishTrainerAssessment`, `archiveTrainerAssessment` |

## User-owned ID routes

No user-owned ID route was found without an ownership check after controller review. Verified checks include:

- Trainer courses: `src/controllers/course.controller.js:326` filters `trainer: req.user._id`.
- Trainer resources: `src/controllers/learningResource.controller.js:366` resolves the owned resource context.
- Trainee enrollments: `src/controllers/enrollment.controller.js:114` filters `trainee: req.user._id`.
- Assessment attempts: `src/controllers/assessmentAttempt.controller.js:416` filters `trainee: req.user._id`.
- Notifications: `src/controllers/notification.controller.js:146` filters `recipient: req.user._id`.
- Certificates: `src/controllers/certificate.controller.js:215` compares the certificate trainee before URL generation.

## Gaps fixed in this audit

The following clear ObjectId-validator omissions were fixed:

- Admin trainer approval, course approval/publish, training-requirement detail/matches/status/select routes.
- Announcement publish/archive routes.
- Feedback course/create/status routes.
- Trainer module/topic/resource/assessment publish/read routes listed in the route declarations.

## Gaps requiring a decision

- A complete row-level ownership proof for every profile subresource and legacy admin route requires a broader behavior change review; no behavior-changing authorization rewrite was applied.
- Public verification routes intentionally use certificate codes rather than MongoDB ObjectIds.
