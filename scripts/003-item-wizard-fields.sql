-- Item wizard: per-core particulars (windings and wiring now live inside each core in item.cores),
-- plus new electrical and additional-detail fields.
ALTER TABLE item ADD COLUMN IF NOT EXISTS rated_voltage text;
ALTER TABLE item ADD COLUMN IF NOT EXISTS ref_ti text;
ALTER TABLE item ADD COLUMN IF NOT EXISTS primary_turns integer;
ALTER TABLE item ADD COLUMN IF NOT EXISTS primary_copper text;
ALTER TABLE item ADD COLUMN IF NOT EXISTS former text;
ALTER TABLE item ADD COLUMN IF NOT EXISTS primary_length_mm double precision;
ALTER TABLE item ADD COLUMN IF NOT EXISTS primary_weight_kg double precision;
ALTER TABLE item ADD COLUMN IF NOT EXISTS total_weight_kg double precision;

-- Move any item-level winding/wiring data into core 1 before dropping the old columns.
UPDATE item
SET cores = jsonb_set(
  cores,
  '{0}',
  coalesce(cores -> 0, '{"elements": []}'::jsonb)
    || jsonb_build_object(
      'windings', windings,
      'secConnection', secondary_connection,
      'wireLengthMm', wire_length_mm,
      'wireColour', wire_colour
    )
)
WHERE jsonb_array_length(cores) > 0
  AND (jsonb_array_length(windings) > 0 OR secondary_connection IS NOT NULL OR wire_length_mm IS NOT NULL OR wire_colour IS NOT NULL);

ALTER TABLE item DROP COLUMN IF EXISTS windings;
ALTER TABLE item DROP COLUMN IF EXISTS secondary_connection;
ALTER TABLE item DROP COLUMN IF EXISTS wire_length_mm;
ALTER TABLE item DROP COLUMN IF EXISTS wire_colour;
