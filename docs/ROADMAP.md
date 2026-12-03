# Kinward development milestones

## 0.2 — Local family administration (this increment)

- Java 25 backend, React/TypeScript dashboard, PostgreSQL and Flyway.
- Corrected build structure, Maven Wrapper and reproducible frontend lockfile.
- Registration/login/logout with revocable cookie sessions, CSRF, password hashing and basic auth throttling.
- Family creation, email and nearby sharing for private invitations, explicit acceptance, revocation, and owner-managed roles and departure approvals.
- Transactional audit events and tenant access checks.
- Manager-only archival of device records; separate personal-consent withdrawal; no age-based privilege differences among ordinary members.
- Device inventory and policy preferences clearly labeled as unenforced.
- Responsive green dashboard with actual navigation and working forms.
- Integration and browser workflow tests; local start instructions and containers.

## 0.3 — Account and operational readiness

Verified email and reliable invitation delivery, password reset, MFA/recovery codes, invitation resend, deliberate ownership transfer, pagination, account erasure/retention, shared throttling, backups and restore drills, monitoring and a deployment security review. Add CI on the chosen repository once connected. Preserve explicit permission tests for every new endpoint.

## 0.4 — Android enrollment prototype

First verify eligibility for applicable Android management APIs and distribution model. Implement a real enrollment handshake, device identity/authentication, capability reporting, scoped consent and its withdrawal. Distinguish adult-owned devices, guardian-managed child devices, work profiles and fully managed devices. Never treat an inventory row as enrollment or claim unsupported controls.

## 0.5 — Content protection

Choose a supported filtering approach, implement policy assignment/versioning and device acknowledgment, explain coverage and bypass limitations, and report actual enforcement state. Evaluate privacy-minimizing telemetry and local processing.

## 0.6 — Remote assistance and iOS

Implement user-visible, per-session assistance only where the OS permits it. Research current Apple entitlement, Family Controls and MDM requirements separately; Android and iOS capabilities will differ. Build appropriate on-device consent and user controls before enabling operations.

## Commercial pilot

Complete threat modeling, abuse-resistant onboarding, child/guardian safeguards, legal/privacy review, app-store/management eligibility, operational support and independent security testing. Estimate delivery dates after platform eligibility and team capacity are established.
