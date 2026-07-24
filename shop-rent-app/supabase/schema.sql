-- Kiraya Khata: Supabase schema
-- Supabase dashboard -> SQL Editor me paste karke "Run" dabayein.

create extension if not exists "pgcrypto";

create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  shop_no text not null,
  rent_amount numeric not null,
  due_day int not null default 5,
  notes text,
  last_paid_date date,
  created_at timestamptz not null default now()
);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  amount numeric not null,
  paid_date date not null,
  receipt_no int,
  created_at timestamptz not null default now()
);

-- Row Level Security
-- App me ab login zaroori hai. Sirf wahi user data padh/badal sakta hai jo
-- Supabase Auth se sign in kiya hua ho — anon (bina login) request ko access
-- nahi milega, chahe usko URL/anon key pata ho.

alter table tenants enable row level security;
alter table payments enable row level security;

create policy "Authenticated users only - tenants" on tenants
  for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "Authenticated users only - payments" on payments
  for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');
