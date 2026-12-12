-- One saved label layout per item code and tap-row count (rows-01 .. rows-12).
CREATE TABLE IF NOT EXISTS label_template (
  id serial PRIMARY KEY,
  item_code text NOT NULL,
  row_count integer NOT NULL CHECK (row_count BETWEEN 1 AND 12),
  width_mm numeric NOT NULL DEFAULT 100 CHECK (width_mm BETWEEN 10 AND 300),
  height_mm numeric NOT NULL DEFAULT 35 CHECK (height_mm BETWEEN 10 AND 300),
  requires_label boolean NOT NULL DEFAULT true,
  requires_barcode boolean NOT NULL DEFAULT false,
  barcode_symbology text NOT NULL DEFAULT 'code128',
  barcode_value text NOT NULL DEFAULT '{{serial}}',
  printer_name text,
  elements jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by text REFERENCES "user"(id) ON DELETE SET NULL,
  updated_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  UNIQUE (item_code, row_count)
);

-- Every print request against a TI; serials are reserved first and confirmed only after the printer succeeds.
CREATE TABLE IF NOT EXISTS label_print (
  id serial PRIMARY KEY,
  ti_id integer NOT NULL REFERENCES technical_instruction(id) ON DELETE CASCADE,
  template_id integer REFERENCES label_template(id) ON DELETE SET NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'printed', 'failed')),
  printer_name text,
  error text,
  created_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  completed_at timestamp
);

CREATE INDEX IF NOT EXISTS label_print_ti_idx ON label_print (ti_id);

CREATE TABLE IF NOT EXISTS label_serial (
  id serial PRIMARY KEY,
  ti_id integer NOT NULL REFERENCES technical_instruction(id) ON DELETE CASCADE,
  print_id integer REFERENCES label_print(id) ON DELETE SET NULL,
  serial text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'printed', 'failed')),
  print_count integer NOT NULL DEFAULT 0,
  printed_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS label_serial_ti_idx ON label_serial (ti_id);
