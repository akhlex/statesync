alter table public.pages
  add column if not exists content text not null default '';
