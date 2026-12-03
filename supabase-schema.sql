create table if not exists public.lot_reports (
  report_id uuid primary key default gen_random_uuid(),
  lot_number integer not null check (lot_number between 1 and 99),
  status text not null check (status in ('lots', 'some', 'nearly', 'full')),
  report_date date not null,
  submitted_at timestamptz not null default now()
);

create index if not exists lot_reports_by_date_and_lot
  on public.lot_reports (report_date, lot_number, submitted_at desc);

alter table public.lot_reports enable row level security;

drop policy if exists "Public can read lot reports" on public.lot_reports;
create policy "Public can read lot reports"
  on public.lot_reports for select to anon, authenticated
  using (true);

drop policy if exists "Public can submit lot reports" on public.lot_reports;
create policy "Public can submit lot reports"
  on public.lot_reports for insert to anon, authenticated
  with check (true);

grant select, insert on public.lot_reports to anon, authenticated;
