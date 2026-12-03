# Implemented API — v1

Base path: `/api/v1`. JSON requests/responses. UUID identifiers. Unknown JSON fields and invalid values return 400. Errors return `{ "message": "..." }`. The contract uses camelCase response fields.

Authentication: `kinward_session` HttpOnly cookie. First GET `/auth/csrf`, retaining its cookie and response `{token}`; send `X-XSRF-TOKEN: <token>` on every POST/PATCH/DELETE. All endpoints except csrf/register/login and `/actuator/health` require an active session.

| Method | Path | Payload / response | Permission |
|---|---|---|---|
| GET | `/auth/csrf` | 200 `{token}` | Public |
| POST | `/auth/register` | `{email,password,fullName}` → 201 `{id,email,fullName}` + session cookie | Public + CSRF |
| POST | `/auth/login` | `{email,password}` → 200 user + rotated session cookie | Public + CSRF |
| GET | `/auth/me` | 200 current user | Signed in |
| POST | `/auth/logout` | 204; expires cookie and deletes session | Signed in |
| GET | `/families` | 200 `[{id,name,role}]` | Own active memberships |
| POST | `/families` | `{name}` → 201 `{id,name,role:"OWNER"}` | Signed in |
| GET | `/families/{family}/members` | 200 `[{userId,email,fullName,role,leaveRequested}]`; request status is visible to the requester and owner | Member |
| PATCH | `/families/{family}/members/{user}` | `{role:"ADMIN"|"MEMBER"}` → 204 | Owner; target cannot be owner |
| POST | `/families/{family}/leave-requests` | 204; records a pending request for the signed-in member | Non-owner member |
| DELETE | `/families/{family}/members/{user}` | 204; approves a pending departure or removes a member and revokes their device consent and issued invites | Owner removing another member |
| POST | `/families/{family}/invitations` | `{email,role:"ADMIN"|"MEMBER"}` → 201 `{id,email,role,token,expiresAt,emailDelivery}` | Owner; admins can invite MEMBER only |
| GET | `/families/{family}/invitations` | Latest 100 `[{id,email,role,expiresAt,createdBy,status}]`; never token/hash | Owner/admin |
| DELETE | `/families/{family}/invitations/{id}` | 204 | Owner or issuing admin |
| POST | `/invitations/accept` | `{token}` → 200 `{familyId}` | Signed-in intended email holder |
| GET | `/families/{family}/devices` | Unarchived `[{id,userId,deviceName,platform,managementStatus}]` | Member |
| POST | `/families/{family}/devices` | `{deviceName,platform:"ANDROID"|"IOS",consentConfirmed:true}` → 201 `{id,managementStatus:"PENDING"}` | Member, records own device |
| POST | `/families/{family}/devices/{id}/withdraw-consent` | 204; record remains visible but REVOKED | Record's owner |
| DELETE | `/families/{family}/devices/{id}` | 204; archives record and revokes consent | Owner/admin only |
| GET | `/families/{family}/policies` | `[{id,name,version,rules}]` | Member |
| POST | `/families/{family}/policies` | `{name,rules}` → 201 `{id,enforcement:"NOT_CONNECTED"}` | Owner/admin |
| GET | `/families/{family}/audit` | Latest 100 `[{id,action,resourceType,resourceId,createdAt,actorName}]` | Owner/admin |

Policy rules must include all four fields with `BLOCK` or `ALLOW`:

```json
{"name":"Everyday browsing","rules":{"adultContent":"BLOCK","malware":"BLOCK","phishing":"BLOCK","gambling":"ALLOW"}}
```

Validation: names max 150 characters; emails max 255, normalized to lowercase; registration passwords minimum 12 characters and maximum 72 UTF-8 bytes. Codes are exactly 43 base64url characters. Expired/consumed/revoked codes return 400. Wrong recipient and authorization failures return 403. Duplicate member/invitation or immutable-owner changes return 409. Missing/expired login returns 401. Authentication rate limiting returns 429.

Invitation email delivery is `SENT` when the optional SMTP relay accepts the message, `FAILED` when the send fails, and `MANUAL` when delivery is unconfigured. The dashboard can open a prefilled draft or share the private code. DELETE device soft-archives the Kinward record. History APIs are bounded to 100 records and do not yet support pagination/export. No endpoints for real enrollment, remote control, location, phone data, account recovery, MFA, policy editing or ownership transfer are provided.
