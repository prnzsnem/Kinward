# Kinward 0.2

**Digital safety for the whole family.**

A local-first Java 25 / Spring Boot backend and React administrator dashboard. This increment provides actual accounts, families, invitations, manager permissions, device inventory, consent records, saved policy preferences and activity history. It does not yet enroll or control phones.

## Quick start on your Mac

Install and open Docker Desktop. No local Java, Maven, Node or PostgreSQL installation is needed for this route.

From the extracted `kinward` folder:

```bash
chmod +x scripts/*.sh backend/mvnw
./scripts/setup.sh
docker compose up --build
```

After the backend and web server start, open **http://localhost:5173**. Always use `localhost` consistently; switching between localhost and 127.0.0.1 changes the cookie host.

1. Create an account (password: 12+ characters, at most 72 UTF-8 bytes).
2. Create a family workspace. You become its owner.
3. Open Members and create an invitation for another email address.
4. Copy the private invitation code and deliver it directly to that person. No email is sent by Kinward in this version.
5. In a separate browser profile/private window, the invitee creates their account with the matching email and selects **Create or join a family** to accept the code.
6. Use Members to manage roles, Devices to manage records, Policies to store preferences, and Activity to inspect changes.

Stop without deleting data: `docker compose down`. The PostgreSQL named volume retains your database. Do not use `down -v` unless you intend to delete that local database.

The setup script generates a unique local database password and does not overwrite an existing `.env`. Local HTTP explicitly uses `SECURE_COOKIES=false`. The application otherwise defaults to secure cookies, requiring HTTPS. All Compose ports bind to loopback.

## Development with local tools

Requirements: JDK 25, Node.js 22.12+ (or supported newer Node), npm, Docker with Compose. Maven 3.9.11 is provided through the Maven Wrapper.

```bash
./scripts/setup.sh
docker compose up -d postgres
./scripts/start-backend.sh
```

In another terminal:

```bash
cd admin-web
npm ci
npm run dev
```

Vite proxies `/api` to the backend at `127.0.0.1:8080`. The browser uses same-origin, HttpOnly session cookies. A session expires after 30 minutes; sign in again. Health endpoint: http://localhost:8080/actuator/health.

`start-backend.sh` explicitly loads `.env`. Spring Boot does not automatically load that file when invoked directly with Maven. If running `./mvnw spring-boot:run` manually, export the environment variables yourself.

## Android and iOS

The [Kinward mobile app](mobile/README.md) runs the family dashboard in a native Expo shell. Configure it with the HTTPS origin serving your dashboard and same-origin API before running it on a phone or simulator.

## Tests

```bash
cd backend
./mvnw test
```

The HTTP integration suite uses a real, disposable embedded PostgreSQL 14.19 instance and Flyway migrations. Docker is not required for the suite; the first run downloads platform-specific database binaries. Run as a regular user, not root. The default local Compose database is PostgreSQL 17. The test database is created automatically; no real user data is used.

```bash
cd admin-web
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Browser tests expect the development backend at port 8080 and a clean, disposable local database. They create synthetic test accounts. See `docs/TESTING.md` for the exact supported setup and execution results.

## Project layout

- `backend/src/main/java/com/kinward`: HTTP controllers, authentication, authorization, secure tokens and errors.
- `backend/src/main/resources/db/migration`: original schema plus additive session/invitation/archival migrations.
- `backend/src/test`: HTTP/database integration tests.
- `admin-web/src`: responsive React dashboard and API client.
- `admin-web/e2e`: real-browser workflow tests.
- `scripts`: environment setup and local backend launch.
- `docs/API.md`: implemented API contract.
- `docs/ARCHITECTURE.md`: components, permission model and data lifecycle.
- `docs/ROADMAP.md`: implemented scope and next milestones.
- `docs/TESTING.md`: verification evidence and limitations.

## Record-management rules

“Manager” means an **OWNER** or **ADMIN**. All ordinary members have the same record permissions, regardless of age. Only managers can archive device records. This removes a record from the visible inventory and ends its recorded consent; it does not erase a phone or delete its contents. Historical rows and audit events remain in the database.

The device owner can independently withdraw personal consent. The record then remains visible as inactive until a manager archives it. Leaving a family revokes that person's device consents, and rejoining never automatically restores them. Child/guardian enrollment is a future, separate workflow.

## Upgrade from 0.1

V1 is unchanged. Flyway applies V2 and V3 to the existing database. Preserve your existing database credentials in `.env`: generating a new password will not change a password already stored in a PostgreSQL volume. The old JWTs are no longer accepted. Sign in again after upgrading. The dashboard no longer reads the old `fg_token` browser-storage key.

## Release boundary

This is a tested local development milestone, not a commercial production release. Before a public pilot: verified email and delivery, recovery/MFA, shared rate limiting, privacy/data retention workflows, managed secrets, HTTPS deployment, backups and restore testing, database roles, monitoring and security review are required. Image tags should be pinned by digest for deployment. No phone-content access, remote wipe, covert monitoring or simulated protection is implemented.
