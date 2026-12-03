-- V1 is deliberately unchanged so existing local databases can migrate.
CREATE TABLE auth_sessions (
 token_hash CHAR(64) PRIMARY KEY,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_sessions_expiry ON auth_sessions(expires_at);
CREATE INDEX idx_sessions_user ON auth_sessions(user_id);
ALTER TABLE family_invitations ADD COLUMN created_by UUID REFERENCES users(id);
ALTER TABLE family_invitations ADD COLUMN revoked_at TIMESTAMPTZ;
CREATE UNIQUE INDEX idx_invite_token ON family_invitations(token_hash);
CREATE INDEX idx_invite_family ON family_invitations(family_id, created_at DESC);
