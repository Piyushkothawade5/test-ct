-- Item Master: reference tables, items and drawings.

CREATE TABLE IF NOT EXISTS swg_size (
  gauge integer PRIMARY KEY CHECK (gauge BETWEEN 0 AND 50),
  diameter_mm numeric(6, 4) NOT NULL CHECK (diameter_mm > 0)
);

INSERT INTO swg_size (gauge, diameter_mm) VALUES
  (10, 3.2510), (11, 2.9460), (12, 2.6420), (13, 2.3370), (14, 2.0320),
  (15, 1.8290), (16, 1.6260), (17, 1.4220), (18, 1.2190), (19, 1.0160),
  (20, 0.9144), (21, 0.8128), (22, 0.7112), (23, 0.6096), (24, 0.5588),
  (25, 0.5080), (26, 0.4572), (27, 0.4166), (28, 0.3759), (29, 0.3454),
  (30, 0.3150), (31, 0.2946), (32, 0.2743), (33, 0.2540), (34, 0.2337),
  (35, 0.2134), (36, 0.1930), (37, 0.1727), (38, 0.1524), (39, 0.1321),
  (40, 0.1219), (41, 0.1118), (42, 0.1016)
ON CONFLICT (gauge) DO NOTHING;

CREATE TABLE IF NOT EXISTS core_material (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true
);

INSERT INTO core_material (name) VALUES
  ('CRGO'), ('CRNO'), ('Nanocrystalline'), ('Amorphous'), ('Mu-metal'), ('Permalloy'), ('Ferrite')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS item (
  id serial PRIMARY KEY,
  item_code text NOT NULL UNIQUE CHECK (item_code ~ '^[0-9]{1,12}$'),
  item_type text NOT NULL DEFAULT 'CT' CHECK (item_type IN ('CT', 'VT')),
  ct_type text,
  customer_part_code text,
  default_customer text,
  primary_ratios jsonb NOT NULL DEFAULT '[]'::jsonb,
  secondary_ratios jsonb NOT NULL DEFAULT '[]'::jsonb,
  cores jsonb NOT NULL DEFAULT '[]'::jsonb,
  windings jsonb NOT NULL DEFAULT '[]'::jsonb,
  bil text,
  frequency_hz integer,
  stc text,
  secondary_connection text,
  wire_length_mm integer,
  wire_colour text,
  secondary_terminal text,
  dimensions text,
  reference_standard text,
  insulation_class text,
  ga_drawing text,
  created_by text REFERENCES "user"(id) ON DELETE SET NULL,
  updated_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS item_customer_part_code_idx ON item (lower(customer_part_code));
CREATE INDEX IF NOT EXISTS item_updated_at_idx ON item (updated_at DESC);

CREATE TABLE IF NOT EXISTS item_drawing (
  item_id integer PRIMARY KEY REFERENCES item(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL,
  data bytea NOT NULL,
  uploaded_by text REFERENCES "user"(id) ON DELETE SET NULL,
  uploaded_at timestamp NOT NULL DEFAULT now()
);
