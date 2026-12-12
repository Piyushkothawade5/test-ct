-- One Technical Instruction per Work Order, created together with it.
CREATE TABLE IF NOT EXISTS technical_instruction (
  id serial PRIMARY KEY,
  work_order_id integer NOT NULL UNIQUE REFERENCES work_order(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending_check' CHECK (status IN ('pending_check', 'checked', 'rejected')),
  revision integer NOT NULL DEFAULT 0,
  revision_note text,
  note text,
  data jsonb NOT NULL,
  corrections jsonb NOT NULL DEFAULT '[]'::jsonb,
  rejection_note text,
  created_by text REFERENCES "user"(id) ON DELETE SET NULL,
  prepared_by text REFERENCES "user"(id) ON DELETE SET NULL,
  prepared_at timestamp,
  checked_by text REFERENCES "user"(id) ON DELETE SET NULL,
  checked_at timestamp,
  approver_id text REFERENCES "user"(id) ON DELETE SET NULL,
  reopened_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS technical_instruction_status_idx ON technical_instruction (status);
