-- Copies per serial, reprints, and admin-approved unlock requests once a TI's serials are used up.

ALTER TABLE label_print ADD COLUMN IF NOT EXISTS copies integer NOT NULL DEFAULT 1 CHECK (copies BETWEEN 1 AND 10);
ALTER TABLE label_print ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'new' CHECK (kind IN ('new', 'reprint'));

CREATE TABLE IF NOT EXISTS label_unlock_request (
  id serial PRIMARY KEY,
  ti_id integer NOT NULL REFERENCES technical_instruction(id) ON DELETE CASCADE,
  from_serial text NOT NULL,
  to_serial text NOT NULL,
  serial_count integer NOT NULL CHECK (serial_count > 0),
  copies integer NOT NULL DEFAULT 1 CHECK (copies BETWEEN 1 AND 10),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'used')),
  requested_by text REFERENCES "user"(id) ON DELETE SET NULL,
  decided_by text REFERENCES "user"(id) ON DELETE SET NULL,
  decision_note text,
  decided_at timestamp,
  used_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS label_unlock_request_ti_idx ON label_unlock_request (ti_id);
CREATE INDEX IF NOT EXISTS label_unlock_request_status_idx ON label_unlock_request (status);
-- Only one open (pending or approved) request per TI at a time.
CREATE UNIQUE INDEX IF NOT EXISTS label_unlock_request_open_idx ON label_unlock_request (ti_id) WHERE status IN ('pending', 'approved');

ALTER TABLE label_print ADD COLUMN IF NOT EXISTS unlock_id integer REFERENCES label_unlock_request(id) ON DELETE SET NULL;
