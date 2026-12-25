# Known limitations

- Legacy certificates retain their existing public `certificateUrl`; new certificates use authenticated Cloudinary storage and short-lived signed URLs.
- Cloudinary cleanup is asynchronous. The configured five-minute grace period, ten-minute processing lease, retry backoff, and 60-second sweep create bounded orphan windows; process crashes or unavailable Cloudinary can extend cleanup until retry succeeds.
- MIME type and filename extension are client-supplied metadata. Server validation checks their declared pairing but does not inspect file magic bytes.
- Cloudinary and email delivery are stubbed in focused tests and are not verified against live providers.
- User-keyed operational rate limits use the process-local in-memory store. Deployments with multiple backend instances need a shared rate-limit store for cluster-wide enforcement.
- Credential transactions require a MongoDB replica set. Local MongoDB 5.0+ binaries require AVX; the AVX-dependent test remains for compatible CI.
- Route ownership was verified for trainer content, monitoring, trainee enrollments/attempts, certificates, and notifications. Legacy admin/profile routes have role protection, but a complete independent ownership proof is unverified; see `docs/ROUTE_AUDIT.md`.
- CI requires Docker access and the MongoDB 8.0 image. No production secrets are committed.
