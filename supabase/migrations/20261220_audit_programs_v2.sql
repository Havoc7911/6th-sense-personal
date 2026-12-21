-- ==============================================================================
-- 6th Sense Personal - Supabase Migration: Cost-Saving Audit Lookup Schema v2
-- Adds structured eligibility rules, dual-bucket payout formulas, exclusivity
-- groups, PA/WV/MD regional targeting, and immediate-unlock referral metadata.
-- ==============================================================================

alter table if exists public.audit_programs
  add column if not exists program_code text,
  add column if not exists pillar text default 'BILL_OPTIMIZATION',
  add column if not exists public_teaser_title text,
  add column if not exists provider text default 'general',
  add column if not exists parent_network text default 'none',
  add column if not exists value_bucket text default 'recurring_monthly',
  add column if not exists calc_mode text default 'flat_monthly',
  add column if not exists amount numeric default 0,
  add column if not exists max_units integer default 1,
  add column if not exists required_plan_cost numeric default 0,
  add column if not exists agreement_months integer default 0,
  add column if not exists allowed_states text[] default array['ALL']::text[],
  add column if not exists exclusivity_group text default 'NONE',
  add column if not exists unlock_immediately boolean default false,
  add column if not exists referral_url text,
  add column if not exists promo_code text,
  add column if not exists verification_channel text,
  add column if not exists required_client_docs jsonb default '[]'::jsonb,
  add column if not exists eligibility_rules jsonb default '{}'::jsonb,
  add column if not exists expires_at date;

create index if not exists audit_programs_pillar_idx on public.audit_programs (pillar);
create index if not exists audit_programs_code_idx on public.audit_programs (program_code);
create index if not exists audit_programs_exclusivity_idx on public.audit_programs (exclusivity_group);
