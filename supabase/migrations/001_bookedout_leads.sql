-- BookedOut Leads Table Migration (Idempotent)
-- Safe to run on an existing Supabase database: does NOT drop or overwrite existing tables or rows.

create extension if not exists pgcrypto;

create table if not exists public.bookedout_leads (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text not null,
  business_name text not null,
  website_url text,
  business_type text not null,
  service_area text not null,
  monthly_appointments text not null,
  primary_goal text not null,
  qualification_status text not null check (qualification_status in ('qualified', 'not_qualified')),
  qualification_reason text,
  status text not null default 'lead_submitted' check (
    status in ('lead_submitted', 'qualified', 'not_qualified', 'booked', 'cancelled', 'rescheduled')
  ),
  source text not null default 'bookedout-landing',
  cal_booking_uid text,
  cal_booking_start timestamptz,
  cal_booking_end timestamptz,
  cal_booking_status text,
  attribution jsonb not null default '{}'::jsonb,
  submission_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexes for deduplication, lookup by email/status, and Cal.com webhook matching
create unique index if not exists bookedout_leads_cal_booking_uid_uidx
  on public.bookedout_leads (cal_booking_uid)
  where cal_booking_uid is not null;

create index if not exists bookedout_leads_email_created_idx
  on public.bookedout_leads (lower(email), created_at desc);

create index if not exists bookedout_leads_status_idx
  on public.bookedout_leads (status, qualification_status);

create index if not exists bookedout_leads_submission_hash_idx
  on public.bookedout_leads (submission_hash, created_at desc)
  where submission_hash is not null;

-- Keep updated_at current on row updates
create or replace function public.set_bookedout_leads_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_bookedout_leads_updated_at on public.bookedout_leads;
create trigger trg_bookedout_leads_updated_at
  before update on public.bookedout_leads
  for each row
  execute function public.set_bookedout_leads_updated_at();

-- Security: Enable Row Level Security with no public policies.
-- Only server-side requests using the Supabase service_role / secret key can read or write leads.
alter table public.bookedout_leads enable row level security;
