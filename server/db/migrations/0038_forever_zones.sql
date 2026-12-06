-- The new zones of WoW Forever (T-57ab), from docs/seed/zones.csv (checked by a test). French names to review (Q9):
-- the English name until then. Zephras Isle floats above the continents: no continent, typed under « Other zone ».
INSERT INTO "zones" ("slug", "name_en", "name_fr", "aliases", "continent") VALUES
  ('riverglades', 'The Riverglades', 'The Riverglades', ARRAY['Riverglades']::text[], 'eastern-kingdoms'),
  ('shendralas', 'Shen''dralas', 'Shen''dralas', ARRAY['Shendralas']::text[], 'kalimdor'),
  ('mount-hyjal', 'Mount Hyjal', 'Mont Hyjal', ARRAY['Hyjal']::text[], 'kalimdor'),
  ('zephras-isle', 'Zephras Isle', 'Zephras Isle', ARRAY['Zephras']::text[], NULL)
ON CONFLICT ("slug") DO NOTHING;
