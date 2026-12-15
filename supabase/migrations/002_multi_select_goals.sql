-- 002: "What is your biggest business goal right now?" is now multi-select.
-- Safe to re-run. Does not drop or rewrite existing data.
--
-- primary_goals (text[]) holds every option the visitor ticked.
-- primary_goal  (text)   is kept and now holds the same options joined with "; ",
--                        so existing views, exports and CRM syncs keep working.

alter table public.bookedout_leads
  add column if not exists primary_goals text[] not null default '{}';

-- Backfill rows created before this migration from the single-choice column.
update public.bookedout_leads
set primary_goals = string_to_array(primary_goal, '; ')
where (primary_goals is null or cardinality(primary_goals) = 0)
  and primary_goal is not null
  and primary_goal <> '';

-- Fast "which leads want X?" filtering, e.g.
--   select * from bookedout_leads where primary_goals @> array['Automate lead follow-ups'];
create index if not exists bookedout_leads_primary_goals_gin
  on public.bookedout_leads using gin (primary_goals);

-- Tell PostgREST (the Supabase API used by /api/lead) about the new column right away.
notify pgrst, 'reload schema';
