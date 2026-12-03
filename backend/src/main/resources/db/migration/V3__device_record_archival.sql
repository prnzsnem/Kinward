-- Consent withdrawal and manager removal are separate events.
ALTER TABLE devices ADD COLUMN archived_at TIMESTAMPTZ;
CREATE INDEX idx_devices_visible ON devices(family_id) WHERE archived_at IS NULL;
