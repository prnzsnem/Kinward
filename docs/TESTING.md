# Verification — 0.2

## Backend

Verified on Java 25.0.5, Maven 3.9.11 and real PostgreSQL 14.19 provided by `embedded-postgres`:

- 17 integration tests passed, zero failures/errors/skips.
- All three Flyway migrations applied successfully to an empty database.
- Executable Spring Boot JAR packaged successfully.
- Packaged JAR started against a separate PostgreSQL database; HTTP health endpoint returned 200.

Tests cover password/session hashes, logout invalidation, CSRF, session rotation and expiry, login failure, duplicate email, Unicode password length, email-bound single-use invitations, expired/revoked invitations, cross-family isolation, role escalation denial, owner invariants, demotion revocation, duplicate invitations, concurrent acceptance, consent validation, manager-only archival, self-withdrawal, leave/rejoin behavior, policy authorization/validation, transaction rollback on audit failure, malformed requests and basic rate limiting.

## Dashboard

`npm run build` passes TypeScript checking and the Vite production build.

Seven React interaction tests passed under Vitest/jsdom. They verify member consent withdrawal without deletion, administrator archival, affirmative consent before inventory creation, administrator invitation limits, owner invitations, server-directed logout, and recovery from an unavailable backend. These tests mock the API; the separate backend suite tests the real database and HTTP security.

`npm audit --omit=dev --audit-level=high` reported zero production dependency vulnerabilities when checked for this increment. This is a point-in-time dependency result, not a security certification.

Three Playwright browser scenarios are included: owner/member invitation and record lifecycle; logout/session invalidation; recoverable API failure. Execution in this workspace was blocked at Chromium startup because the environment disallows the Unix socket Chromium requires. **No successful browser run, screenshot review or responsive visual verification is claimed.** These tests remain pending on your local machine.

To run them locally, start PostgreSQL and the backend using the README's development workflow. Then:

```bash
cd admin-web
npm ci
npm test
npx playwright install chromium
npm run test:e2e
```

The Playwright runner starts Vite if needed. It uses synthetic email addresses under example.com and separate browser contexts. Use an empty development database, never production. The tests do not deliver emails or control devices. They may consume the local auth rate limit during repeated runs; allow the 15-minute window to expire or increase AUTH_RATE_LIMIT only in your test environment.

## Not verified here

Docker is unavailable in this workspace, so the Compose build/start flow has not been executed. PostgreSQL 17 in Compose, macOS/Apple Silicon execution, mobile browser rendering, and public deployment remain unverified. Configuration and documentation are included for local validation. Do not interpret the package as production certification.
