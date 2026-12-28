create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(btrim(text)) > 0),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.tasks enable row level security;

create policy "Public can read tasks"
  on public.tasks
  for select
  to anon
  using (true);

create policy "Public can insert tasks"
  on public.tasks
  for insert
  to anon
  with check (true);

create policy "Public can update tasks"
  on public.tasks
  for update
  to anon
  using (true)
  with check (true);

create policy "Public can delete tasks"
  on public.tasks
  for delete
  to anon
  using (true);
