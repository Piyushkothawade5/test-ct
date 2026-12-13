-- Work Orders: settings, TI number counter and the work_order table.
CREATE TABLE IF NOT EXISTS app_setting (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ti_counter (
  fy_start integer PRIMARY KEY,
  last_seq integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS work_order (
  id serial PRIMARY KEY,
  ti_number text NOT NULL UNIQUE,
  ti_year integer NOT NULL,
  ti_seq integer NOT NULL,
  item_id integer NOT NULL REFERENCES item(id) ON DELETE RESTRICT,
  wo_number text NOT NULL,
  customer text NOT NULL,
  po_number text,
  po_date date,
  po_item_number text,
  quantity integer NOT NULL CHECK (quantity > 0),
  specification_note text,
  serial_prefix text,
  serial_start integer,
  serial_end integer,
  serial_manual boolean NOT NULL DEFAULT false,
  ti_checked boolean NOT NULL DEFAULT false,
  created_by text REFERENCES "user"(id) ON DELETE SET NULL,
  updated_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  UNIQUE (ti_year, ti_seq)
);
CREATE INDEX IF NOT EXISTS work_order_wo_number_idx ON work_order (wo_number);
CREATE INDEX IF NOT EXISTS work_order_item_idx ON work_order (item_id);
CREATE INDEX IF NOT EXISTS work_order_serial_idx ON work_order (serial_prefix, serial_end);

-- Admin-editable rules. Business logic reads these; nothing is hardcoded in code.
INSERT INTO app_setting (key, value) VALUES
  ('ti.numbering', '{"pattern":"TI/{fy}/{seq}","sequencePadding":4,"fiscalYearStartMonth":4}'::jsonb),
  ('serial.rule', '{"pattern":"{yymm}{code}{seq}","sequencePadding":5,"ctTypeCodes":{"Measuring":"M","Protection":"P","Measuring & Protection":"MP","PS Class":"PS"}}'::jsonb),
  ('workorder.required', '["itemCode","woNumber","customer","poNumber","quantity"]'::jsonb),
  ('workorder.specification', '[{"label":"CT type","source":"ctType"},{"label":"Ratio","source":"ratio"},{"label":"Rated voltage","source":"ratedVoltage"},{"label":"Insulation level","source":"bil"},{"label":"Frequency","source":"frequencyHz","suffix":" Hz"},{"label":"STC","source":"stc"},{"label":"Standard","source":"referenceStandard"}]'::jsonb)
ON CONFLICT (key) DO NOTHING;
