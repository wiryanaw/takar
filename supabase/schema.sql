-- Takar database. Paste into Supabase: SQL Editor, New query, Run.
-- Safe to run again: it only creates what is missing.
--
-- Every table is keyed by the signed in person's id, and row level security
-- makes sure a person can only ever read or change their own rows.

-- One row per person: name, height, goal, settings.
create table if not exists public.profiles (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  onboarded       boolean     not null default false,
  profile         jsonb       not null default '{}'::jsonb,
  goal            jsonb,
  settings        jsonb       not null default '{}'::jsonb,
  recent_searches jsonb       not null default '[]'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- One weigh in per person per day.
create table if not exists public.entries (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  date       date        not null,
  time       text        not null check (time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  kg         numeric(5,2) not null check (kg > 0 and kg < 700),
  tag        text,
  note       text        check (char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- Body measurements, at most one set per day.
create table if not exists public.measurements (
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null,
  body_fat   numeric(4,1) check (body_fat between 0 and 100),
  waist      numeric(5,1) check (waist > 0),
  hips       numeric(5,1) check (hips > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.profiles     enable row level security;
alter table public.entries      enable row level security;
alter table public.measurements enable row level security;

-- Same four rules on each table: only your own rows.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'entries', 'measurements'] loop
    execute format('drop policy if exists "own rows: select" on public.%I', t);
    execute format('drop policy if exists "own rows: insert" on public.%I', t);
    execute format('drop policy if exists "own rows: update" on public.%I', t);
    execute format('drop policy if exists "own rows: delete" on public.%I', t);
    execute format('create policy "own rows: select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
