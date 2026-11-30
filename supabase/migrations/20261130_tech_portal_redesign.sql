-- Migration: 20261130_tech_portal_redesign.sql
-- Adds structured metadata & include_in_summary to ticket_events,
-- intake jsonb to quotes, and client_profiles table with RLS + Realtime.

-- 1. Structured metadata & summary flag on ticket_events
ALTER TABLE public.ticket_events ADD COLUMN IF NOT EXISTS metadata jsonb DEFAULT '{}'::jsonb;
ALTER TABLE public.ticket_events ADD COLUMN IF NOT EXISTS include_in_summary boolean DEFAULT true;

-- 2. Structured intake jsonb on quotes (info requests)
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS intake jsonb DEFAULT '{}'::jsonb;

-- 3. Client profiles table (devices/lines, contact info, child info, saved accounts)
CREATE TABLE IF NOT EXISTS public.client_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  email text NOT NULL UNIQUE,
  name text,
  phone text,
  address text,
  snap_medicaid text,
  hardship_financing boolean DEFAULT false,
  hardship_details text,
  child_info jsonb NOT NULL DEFAULT '[]'::jsonb,
  devices jsonb NOT NULL DEFAULT '[]'::jsonb,
  accounts jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS client_profiles_email_lower_idx ON public.client_profiles (lower(email));
ALTER TABLE public.client_profiles ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'client_profiles' AND policyname = 'admin_all_client_profiles'
  ) THEN
    CREATE POLICY "admin_all_client_profiles" ON public.client_profiles FOR ALL
      USING (auth.jwt() ->> 'email' = 'jmcc5271@gmail.com')
      WITH CHECK (auth.jwt() ->> 'email' = 'jmcc5271@gmail.com');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'client_profiles' AND policyname = 'client_own_profile'
  ) THEN
    CREATE POLICY "client_own_profile" ON public.client_profiles FOR ALL
      USING (lower(auth.jwt() ->> 'email') = lower(email))
      WITH CHECK (lower(auth.jwt() ->> 'email') = lower(email));
  END IF;
END $$;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.client_profiles;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
