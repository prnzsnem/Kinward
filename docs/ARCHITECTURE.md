# Architecture and decisions — 0.2

## Components

The React/TypeScript SPA calls `/api/v1` through Vite in development or Nginx in Compose. Spring Boot 3.5.16 runs on Java 25. JDBC with explicit parameterized SQL provides predictable tenant-scoped queries. Flyway controls schema evolution in PostgreSQL. No mobile agent or enforcement service exists yet.

Controllers are grouped by authentication, family administration and inventory. `FamilyAccess` centralizes role checks, family row locks and audit insertion. `Tokens` generates 256-bit random tokens and stores only SHA-256 hashes.

## Authentication

Passwords use BCrypt cost 12, with a 72-byte UTF-8 limit checked before encoding. Login failures for absent and known accounts both perform BCrypt verification. Session cookies are HttpOnly, SameSite=Strict, host-scoped and Secure by default. Sessions last 30 minutes, are stored as hashes, and are revoked server-side on logout and rotation. The user must still have ACTIVE status on every authenticated request.

CSRF protection applies to every mutation, including registration and login. The browser fetches its CSRF token from GET `/auth/csrf`; an HttpOnly cookie binds the token to that browser and `X-XSRF-TOKEN` carries it on writes. The API client keeps that token in memory. Authentication tokens are never placed in localStorage/sessionStorage or URLs.

The initial auth limiter is an in-process, bounded 15-minute per-address counter (20 attempts by default). It deliberately ignores untrusted forwarding headers. Behind the included reverse proxy it may group clients under the proxy's address; configure a trusted edge and distributed rate limiter before public deployment. It resets on process restart and does not replace abuse protection.

## Role matrix

| Action | Owner | Administrator | Member |
|---|---|---|---|
| View members, device inventory and policies | Yes | Yes | Yes |
| Invite a member | Yes | Yes | No |
| Invite an administrator | Yes | No | No |
| Change another member's role | Yes | No | No |
| Remove another member | Yes | No | No |
| Revoke pending invitation | Any | Own only | No |
| View latest 100 invitations and audit events | Yes | Yes | No |
| Add own consented device record | Yes | Yes | Yes |
| Withdraw consent for own record | Yes | Yes | Yes |
| Archive any family device record | Yes | Yes | No |
| Create policy | Yes | Yes | No |
| Leave family | No (owner must remain) | Yes | Yes |

The owner role cannot be reassigned, removed or demoted in this increment. Ownership transfer needs a separate, deliberate workflow. All ordinary member accounts have identical record permissions; age is not inferred from an account. Adults retain consent withdrawal. Child/guardian accounts are not implemented.

## Invitations and concurrency

Invitations contain a random 256-bit code, shown only once; only its hash is persisted. They expire after 48 hours and bind to a normalized email and explicit role. Matching the account email alone is insufficient: acceptance requires possession of the code. Email verification and automated delivery remain future work; managers must deliver codes privately to the intended recipient.

Every family mutation locks the family row before checking permissions and writing. Acceptance rechecks expiry/revocation, the creator's current permission, and existing membership under that lock. Concurrent accepts have one winner. Demoting/removing an administrator revokes their unaccepted invitations. Existing active members cannot be silently re-invited into a different role.

## Transactions and tenant separation

Family creation, invitation acceptance/revocation, role changes, member removal, inventory changes and policy creation are transactional. Associated audit writes commit with the action; audit failure rolls the action back. Family IDs in URLs are untrusted: every operation requires membership/role checks, and queries scope resources to their family. PostgreSQL RLS and separate restricted database roles are not implemented yet.

## Data model and lifecycle

V1: `users`, `families`, `family_members`, `family_invitations`, `devices`, `device_consents`, `policies`, `policy_versions`, `audit_logs`.

V2: `auth_sessions`, invitation creator/revocation and lookup indexes.

V3: `devices.archived_at`, separating record archival from consent withdrawal.

Device status flow: PENDING inventory record → REVOKED when consent is withdrawn, a member leaves/is removed, or a manager archives it. `archived_at` removes the record from visible inventory. These are database states, never claims of actual phone enrollment or protection. Rejoining does not reactivate consent. Archival retains historical consent and audit evidence; permanent erasure and retention policy need a later privacy workflow.

Policies store validated BLOCK/ALLOW values for adult content, malware, phishing and gambling. Only initial version creation is supported, not editing or deployment. No policy is applied to a device.

## Deployment boundary

The default workflow is local-only, with loopback port bindings. Docker packages a Java backend, PostgreSQL and unprivileged Nginx frontend. Browser dependencies are locked by `package-lock.json`; Maven versions are governed by the pinned Spring Boot BOM. Build stages do not run integration tests; run the explicit test suite before packaging. The Docker path is separate from verification of local Java and Node execution.
