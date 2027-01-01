create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  unit text not null,
  reorder_level numeric not null default 0 check (reorder_level >= 0),
  created_at timestamptz not null default now()
);

create unique index if not exists materials_normalized_name_key
  on public.materials (lower(btrim(name)));

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  movement_type text not null,
  quantity numeric not null,
  counted_quantity numeric,
  movement_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.stock_movements add column if not exists counted_quantity numeric;
alter table public.stock_movements drop constraint if exists stock_movements_movement_type_check;
alter table public.stock_movements add constraint stock_movements_movement_type_check
  check (movement_type in ('received', 'used', 'adjustment'));
alter table public.stock_movements drop constraint if exists stock_movements_quantity_check;
alter table public.stock_movements add constraint stock_movements_quantity_check
  check (movement_type = 'adjustment' or quantity > 0);
alter table public.stock_movements drop constraint if exists stock_movements_counted_quantity_check;
alter table public.stock_movements add constraint stock_movements_counted_quantity_check
  check (
    (movement_type = 'adjustment' and counted_quantity is not null and counted_quantity >= 0)
    or (movement_type <> 'adjustment' and counted_quantity is null)
  );

create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  work_date date not null default current_date,
  work_completed text not null,
  challenges text,
  created_at timestamptz not null default now()
);

create table if not exists public.labour_attendance (
  id uuid primary key default gen_random_uuid(),
  attendance_date date not null default current_date,
  trade text not null,
  worker_count integer not null check (worker_count > 0),
  hours numeric not null default 0 check (hours >= 0),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.project_updates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  created_at timestamptz not null default now()
);

grant select on public.materials, public.stock_movements, public.daily_logs,
  public.labour_attendance, public.project_updates to anon, authenticated;
grant insert, update, delete on public.materials, public.stock_movements, public.daily_logs,
  public.labour_attendance, public.project_updates to authenticated;

alter table public.materials enable row level security;
alter table public.stock_movements enable row level security;
alter table public.daily_logs enable row level security;
alter table public.labour_attendance enable row level security;
alter table public.project_updates enable row level security;

drop policy if exists "Public can read materials" on public.materials;
create policy "Public can read materials" on public.materials for select to anon, authenticated using (true);
drop policy if exists "Authenticated users manage materials" on public.materials;
drop policy if exists "Authenticated admins manage materials" on public.materials;
create policy "Authenticated admins manage materials" on public.materials for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Public can read stock movements" on public.stock_movements;
create policy "Public can read stock movements" on public.stock_movements for select to anon, authenticated using (true);
drop policy if exists "Authenticated users manage stock movements" on public.stock_movements;
drop policy if exists "Authenticated admins manage stock movements" on public.stock_movements;
create policy "Authenticated admins manage stock movements" on public.stock_movements for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Public can read daily logs" on public.daily_logs;
create policy "Public can read daily logs" on public.daily_logs for select to anon, authenticated using (true);
drop policy if exists "Authenticated users manage daily logs" on public.daily_logs;
drop policy if exists "Authenticated admins manage daily logs" on public.daily_logs;
create policy "Authenticated admins manage daily logs" on public.daily_logs for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Public can read labour attendance" on public.labour_attendance;
create policy "Public can read labour attendance" on public.labour_attendance for select to anon, authenticated using (true);
drop policy if exists "Authenticated users manage labour attendance" on public.labour_attendance;
drop policy if exists "Authenticated admins manage labour attendance" on public.labour_attendance;
create policy "Authenticated admins manage labour attendance" on public.labour_attendance for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Public can read project updates" on public.project_updates;
create policy "Public can read project updates" on public.project_updates for select to anon, authenticated using (true);
drop policy if exists "Authenticated users manage project updates" on public.project_updates;
drop policy if exists "Authenticated admins manage project updates" on public.project_updates;
create policy "Authenticated admins manage project updates" on public.project_updates for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
