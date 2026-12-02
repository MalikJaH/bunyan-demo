-- Seed data. Bethlehem is the only active municipality in the MVP.
insert into public.municipalities (id, name_ar, active) values
  ('bethlehem', 'بيت لحم', true),
  ('ramallah', 'رام الله والبيرة', false),
  ('hebron', 'الخليل', false),
  ('nablus', 'نابلس', false)
on conflict (id) do nothing;

-- PLACEHOLDER zone values carried over from the prototype. They have NO source and
-- are NOT verified, so the app will never report a study as compliant with them.
-- Replace through the in-app Rules page (admin) once the sourced values are confirmed.
insert into public.zone_rules
  (municipality_id, zone_code, name_ar, min_area, coverage_pct, max_floors, setback_front, setback_side, setback_rear, parking_per_unit)
values
  ('bethlehem', 'A', 'سكن أ', 1000, 36, 4, 5, 4, 4, 1),
  ('bethlehem', 'B', 'سكن ب', 750, 40, 4, 4, 3, 3, 1),
  ('bethlehem', 'C', 'سكن ج', 500, 48, 4, 3, 3, 3, 1)
on conflict (municipality_id, zone_code) do nothing;
