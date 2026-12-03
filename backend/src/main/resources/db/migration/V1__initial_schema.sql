CREATE TABLE users (
 id UUID PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE, password_hash TEXT NOT NULL,
 full_name VARCHAR(150) NOT NULL, status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
 email_verified_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE families (
 id UUID PRIMARY KEY, name VARCHAR(150) NOT NULL,
 owner_user_id UUID NOT NULL REFERENCES users(id),
 status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE family_members (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 role VARCHAR(30) NOT NULL CHECK(role IN ('OWNER','ADMIN','MEMBER')),
 status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE', joined_at TIMESTAMPTZ,
 UNIQUE(family_id,user_id)
);
CREATE TABLE family_invitations (
 id UUID PRIMARY KEY, family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 invited_email VARCHAR(255) NOT NULL, invited_role VARCHAR(30) NOT NULL CHECK(invited_role IN ('ADMIN','MEMBER')),
 token_hash TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL, accepted_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE devices (
 id UUID PRIMARY KEY, family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES users(id), device_name VARCHAR(150) NOT NULL,
 platform VARCHAR(20) NOT NULL CHECK(platform IN ('ANDROID','IOS')),
 enrollment_mode VARCHAR(50) NOT NULL, management_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), revoked_at TIMESTAMPTZ
);
CREATE TABLE device_consents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES users(id), consent_version VARCHAR(30) NOT NULL,
 consent_scope JSONB NOT NULL, granted_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ
);
CREATE TABLE policies (
 id UUID PRIMARY KEY, family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 name VARCHAR(150) NOT NULL, status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
 created_by UUID NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE policy_versions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), policy_id UUID NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
 version_number INTEGER NOT NULL, rules JSONB NOT NULL, created_by UUID NOT NULL REFERENCES users(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(policy_id,version_number)
);
CREATE TABLE audit_logs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 actor_user_id UUID REFERENCES users(id), action VARCHAR(100) NOT NULL, resource_type VARCHAR(50) NOT NULL,
 resource_id UUID, metadata JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_members_user ON family_members(user_id);
CREATE INDEX idx_devices_family ON devices(family_id);
CREATE INDEX idx_policies_family ON policies(family_id);
CREATE INDEX idx_audit_family_created ON audit_logs(family_id,created_at DESC);
