-- Reference data only (categories). No fake users, professionals or requests.
insert into public.professional_categories (slug, name, sort_order) values
  ('civil-engineers', 'Civil Engineers', 1),
  ('structural-engineers', 'Structural Engineers', 2),
  ('architects', 'Architects', 3),
  ('house-designers', 'House Designers', 4),
  ('interior-designers', 'Interior Designers', 5),
  ('contractors', 'Contractors', 6),
  ('masons', 'Masons', 7),
  ('electricians', 'Electricians', 8),
  ('plumbers', 'Plumbers', 9),
  ('carpenters', 'Carpenters', 10),
  ('painters', 'Painters', 11),
  ('welders', 'Welders', 12),
  ('steel-workers', 'Steel and Iron Workers', 13),
  ('tile-installers', 'Tile Installers', 14)
on conflict (slug) do nothing;
