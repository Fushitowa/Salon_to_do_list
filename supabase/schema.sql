create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(btrim(text)) > 0),
  completed boolean not null default false,
  description text,
  list_name text not null default 'Personal',
  due_date date,
  tags text[] not null default '{}',
  subtasks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.tasks
  add column if not exists description text,
  add column if not exists list_name text not null default 'Personal',
  add column if not exists due_date date,
  add column if not exists tags text[] not null default '{}',
  add column if not exists subtasks jsonb not null default '[]'::jsonb;

alter table public.tasks enable row level security;

grant usage on schema public to anon;
grant select, insert, update, delete on table public.tasks to anon;

drop policy if exists "Public can read tasks" on public.tasks;
create policy "Public can read tasks"
  on public.tasks
  for select
  to anon
  using (true);

drop policy if exists "Public can insert tasks" on public.tasks;
create policy "Public can insert tasks"
  on public.tasks
  for insert
  to anon
  with check (true);

drop policy if exists "Public can update tasks" on public.tasks;
create policy "Public can update tasks"
  on public.tasks
  for update
  to anon
  using (true)
  with check (true);

drop policy if exists "Public can delete tasks" on public.tasks;
create policy "Public can delete tasks"
  on public.tasks
  for delete
  to anon
  using (true);

notify pgrst, 'reload schema';
