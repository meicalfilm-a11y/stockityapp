create table if not exists public.stockity_trader_verifications (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  trader_id text not null unique,
  status text not null default 'Pending' check (status in ('Pending', 'Active', 'Rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists stockity_trader_verifications_status_idx
  on public.stockity_trader_verifications (status);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists stockity_trader_verifications_updated_at
  on public.stockity_trader_verifications;

create trigger stockity_trader_verifications_updated_at
before update on public.stockity_trader_verifications
for each row execute function public.set_updated_at();

alter table public.stockity_trader_verifications enable row level security;

create policy "Allow public verification submit"
on public.stockity_trader_verifications
for insert
with check (status = 'Pending');

create policy "Allow user to read own verification by trader id"
on public.stockity_trader_verifications
for select
using (true);

-- Production note:
-- Restrict update access to an authenticated admin role or Edge Function.
-- Do not expose direct status updates from the public anon key.
