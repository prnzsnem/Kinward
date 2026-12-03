# Kinward project context

Kinward is a commercial family-safety project being developed incrementally, local first and cloud later. Current implementation is a Java 25 / Spring Boot backend and React/TypeScript administrator dashboard with PostgreSQL/Flyway. Android and iOS agents are future work.

- Read README.md and docs/ROADMAP.md before extending the project.
- Keep the Java 25 requirement and use backend/mvnw.
- Preserve applied Flyway migrations; add a new migration for schema changes.
- Managers mean OWNER or ADMIN. All ordinary members have the same Kinward record permissions regardless of age. Only managers archive device records. Personal consent withdrawal is a separate operation that marks the record inactive. Archival never means wiping phone contents.
- Keep adult consent explicit and revocable. Do not infer consent from group membership or label inventory as enrolled/protected.
- Preserve family-scoped authorization, transaction/audit atomicity, hashed tokens, CSRF and HttpOnly sessions.
- Backend check: cd backend && ./mvnw test.
- Dashboard checks: cd admin-web && npm ci && npm test && npm run build.
- Real-browser checks: start a disposable local backend, then cd admin-web && npx playwright install chromium && npm run test:e2e.
- Report blocked/unrun checks honestly. See docs/TESTING.md for the 0.2 verification baseline.
- Never include real credentials, local .env, database volumes, dependencies or build caches in source archives.
