-- Run once in Supabase: SQL editor > New query > paste > Run.
-- You can reuse the same free Supabase project as another app: this is a separate table.
create table if not exists public.music_space (
  id text primary key,
  data jsonb not null,
  rev integer not null default 1,
  updated_at timestamptz not null default now()
);
-- Only the app's server (service role key) may read or write.
alter table public.music_space enable row level security;
-- Newer Supabase projects don't give the server key access to new tables by default:
grant select, insert, update, delete on table public.music_space to service_role;
