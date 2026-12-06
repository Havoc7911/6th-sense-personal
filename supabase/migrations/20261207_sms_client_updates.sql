-- Migration: 20261207_sms_client_updates.sql
-- Adds two-way SMS & MMS support:
-- 1. public.sms_consents (immutable TCPA opt-in/opt-out audit trail)
-- 2. public.sms_messages (outbound & inbound SMS/MMS log with delivery tracking)
-- 3. Additive columns on client_profiles, messages, and ticket_files
-- 4. RLS policies, Realtime publication entries, and SECURITY DEFINER RPC set_client_sms_consent

CREATE TABLE IF NOT EXISTS public.sms_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  ticket_id uuid REFERENCES public.tickets (id) ON DELETE SET NULL,
  client_email text,
  client_name text,
  phone_raw text NOT NULL,
  phone_e164 text NOT NULL,
  status text NOT NULL CHECK (status IN ('opted_in', 'opted_out')),
  consent_method text NOT NULL,
  consent_disclosure text,
  recorded_by text,
  notes text,
  user_agent text
);

CREATE INDEX IF NOT EXISTS sms_consents_phone_created_idx ON public.sms_consents (phone_e164, created_at DESC);
CREATE INDEX IF NOT EXISTS sms_consents_ticket_created_idx ON public.sms_consents (ticket_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sms_consents_email_lower_idx ON public.sms_consents (lower(client_email));

ALTER TABLE public.sms_consents ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.sms_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ticket_id uuid REFERENCES public.tickets (id) ON DELETE SET NULL,
  event_id uuid REFERENCES public.ticket_events (id) ON DELETE SET NULL,
  direction text NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  from_phone text NOT NULL,
  to_phone text NOT NULL,
  body text NOT NULL DEFAULT '',
  media_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  has_ics boolean NOT NULL DEFAULT false,
  provider text NOT NULL DEFAULT 'logged',
  provider_sid text,
  delivery_status text NOT NULL DEFAULT 'queued',
  error_message text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS sms_messages_ticket_created_idx ON public.sms_messages (ticket_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sms_messages_provider_sid_idx ON public.sms_messages (provider_sid);
CREATE INDEX IF NOT EXISTS sms_messages_from_created_idx ON public.sms_messages (from_phone, created_at DESC);
CREATE INDEX IF NOT EXISTS sms_messages_to_created_idx ON public.sms_messages (to_phone, created_at DESC);

ALTER TABLE public.sms_messages ENABLE ROW LEVEL SECURITY;

-- Additive columns on existing tables
ALTER TABLE public.client_profiles ADD COLUMN IF NOT EXISTS sms_authorized boolean NOT NULL DEFAULT false;
ALTER TABLE public.client_profiles ADD COLUMN IF NOT EXISTS sms_phone_e164 text;
ALTER TABLE public.client_profiles ADD COLUMN IF NOT EXISTS sms_consent_method text;
ALTER TABLE public.client_profiles ADD COLUMN IF NOT EXISTS sms_consent_at timestamptz;
ALTER TABLE public.client_profiles ADD COLUMN IF NOT EXISTS sms_opted_out_at timestamptz;

ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'portal';
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.ticket_files ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'portal';

-- RLS Policies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sms_consents' AND policyname = 'admin_all_sms_consents'
  ) THEN
    CREATE POLICY "admin_all_sms_consents" ON public.sms_consents FOR ALL
      USING (auth.jwt() ->> 'email' = 'jmcc5271@gmail.com')
      WITH CHECK (auth.jwt() ->> 'email' = 'jmcc5271@gmail.com');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sms_consents' AND policyname = 'client_view_own_sms_consents'
  ) THEN
    CREATE POLICY "client_view_own_sms_consents" ON public.sms_consents FOR SELECT
      USING (lower(auth.jwt() ->> 'email') = lower(client_email));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sms_consents' AND policyname = 'public_insert_sms_consents_intake'
  ) THEN
    CREATE POLICY "public_insert_sms_consents_intake" ON public.sms_consents FOR INSERT
      WITH CHECK (consent_method = 'intake_form');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sms_messages' AND policyname = 'admin_all_sms_messages'
  ) THEN
    CREATE POLICY "admin_all_sms_messages" ON public.sms_messages FOR ALL
      USING (auth.jwt() ->> 'email' = 'jmcc5271@gmail.com')
      WITH CHECK (auth.jwt() ->> 'email' = 'jmcc5271@gmail.com');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sms_messages' AND policyname = 'client_view_own_sms_messages'
  ) THEN
    CREATE POLICY "client_view_own_sms_messages" ON public.sms_messages FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.tickets
          WHERE id = public.sms_messages.ticket_id
          AND lower(email) = lower(auth.jwt() ->> 'email')
        )
      );
  END IF;
END $$;

-- Realtime Publication
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sms_messages;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sms_consents;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- SECURITY DEFINER RPC for Client Portal (magic-link + email-gate) & Tech SMS consent
CREATE OR REPLACE FUNCTION public.set_client_sms_consent(
  p_client_email text,
  p_phone_raw text,
  p_phone_e164 text,
  p_ticket_id uuid DEFAULT NULL,
  p_authorized boolean DEFAULT true,
  p_consent_method text DEFAULT 'client_portal',
  p_consent_disclosure text DEFAULT NULL,
  p_recorded_by text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(trim(COALESCE(p_client_email, '')));
  v_now timestamptz := now();
  v_caller_email text := lower(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_is_admin boolean := (v_caller_email = 'jmcc5271@gmail.com');
  v_ticket public.tickets%ROWTYPE;
  v_resolved_ticket_id uuid := p_ticket_id;
  v_event public.ticket_events%ROWTYPE;
  v_consent public.sms_consents%ROWTYPE;
  v_prefs_patch jsonb;
  v_existing_intake jsonb;
  v_existing_prefs jsonb;
  v_next_intake jsonb;
  v_status text := CASE WHEN p_authorized THEN 'opted_in' ELSE 'opted_out' END;
  v_note text;
BEGIN
  IF v_email = '' AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Client email is required.';
  END IF;

  IF p_ticket_id IS NOT NULL THEN
    SELECT * INTO v_ticket FROM public.tickets WHERE id = p_ticket_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ticket not found';
    END IF;
    IF NOT v_is_admin AND lower(trim(COALESCE(v_ticket.email, ''))) <> v_email THEN
      RAISE EXCEPTION 'Unauthorized: email does not match ticket';
    END IF;
    IF v_email = '' THEN
      v_email := lower(trim(COALESCE(v_ticket.email, '')));
    END IF;
  END IF;

  v_prefs_patch := jsonb_build_object(
    'smsClientAuthorized', p_authorized,
    'smsPhone', COALESCE(NULLIF(trim(p_phone_raw), ''), p_phone_e164),
    'smsPhoneE164', p_phone_e164,
    'smsConsentMethod', COALESCE(NULLIF(trim(p_consent_method), ''), CASE WHEN p_authorized THEN 'client_portal' ELSE 'tech_revoked' END),
    'smsOptedOut', (NOT p_authorized),
    'smsConsentBy', COALESCE(NULLIF(trim(p_recorded_by), ''), CASE WHEN v_is_admin THEN 'Technician' ELSE v_email END),
    'smsConsentDisclosure', COALESCE(p_consent_disclosure, ''),
    'smsConsentNotes', COALESCE(p_notes, '')
  );

  IF p_authorized THEN
    v_prefs_patch := v_prefs_patch || jsonb_build_object(
      'smsConsentAt', v_now,
      'smsOptedOutAt', NULL
    );
  ELSE
    v_prefs_patch := v_prefs_patch || jsonb_build_object(
      'smsOptedOutAt', v_now
    );
  END IF;

  -- Update targeted ticket or all active tickets for this email
  IF p_ticket_id IS NOT NULL THEN
    v_existing_intake := COALESCE(v_ticket.intake, '{}'::jsonb);
    v_existing_prefs := COALESCE(v_existing_intake -> 'notificationPrefs', '{}'::jsonb);
    v_next_intake := v_existing_intake || jsonb_build_object('notificationPrefs', v_existing_prefs || v_prefs_patch);

    UPDATE public.tickets
    SET intake = v_next_intake
    WHERE id = p_ticket_id
    RETURNING * INTO v_ticket;
  ELSE
    UPDATE public.tickets t
    SET intake = COALESCE(t.intake, '{}'::jsonb) || jsonb_build_object(
      'notificationPrefs',
      COALESCE(t.intake -> 'notificationPrefs', '{}'::jsonb) || v_prefs_patch
    )
    WHERE lower(trim(t.email)) = v_email
      AND COALESCE(t.status, 'Pending') NOT IN ('Completed', 'Cancelled');

    SELECT * INTO v_ticket
    FROM public.tickets
    WHERE lower(trim(email)) = v_email
    ORDER BY created_at DESC
    LIMIT 1;

    v_resolved_ticket_id := v_ticket.id;
  END IF;

  -- Update client_profiles if present
  IF v_email <> '' THEN
    UPDATE public.client_profiles
    SET
      sms_authorized = p_authorized,
      sms_phone_e164 = COALESCE(NULLIF(p_phone_e164, ''), sms_phone_e164),
      sms_consent_method = COALESCE(NULLIF(trim(p_consent_method), ''), sms_consent_method),
      sms_consent_at = CASE WHEN p_authorized THEN v_now ELSE sms_consent_at END,
      sms_opted_out_at = CASE WHEN p_authorized THEN NULL ELSE v_now END,
      updated_at = v_now
    WHERE lower(email) = v_email;
  END IF;

  -- Record immutable consent audit row
  INSERT INTO public.sms_consents (
    ticket_id,
    client_email,
    client_name,
    phone_raw,
    phone_e164,
    status,
    consent_method,
    consent_disclosure,
    recorded_by,
    notes,
    user_agent
  )
  VALUES (
    v_resolved_ticket_id,
    NULLIF(v_email, ''),
    COALESCE(v_ticket.name, NULL),
    COALESCE(NULLIF(trim(p_phone_raw), ''), p_phone_e164),
    p_phone_e164,
    v_status,
    COALESCE(NULLIF(trim(p_consent_method), ''), CASE WHEN p_authorized THEN 'client_portal' ELSE 'tech_revoked' END),
    p_consent_disclosure,
    COALESCE(NULLIF(trim(p_recorded_by), ''), CASE WHEN v_is_admin THEN 'Technician' ELSE v_email END),
    p_notes,
    p_user_agent
  )
  RETURNING * INTO v_consent;

  -- Log Client Authorization event on the resolved ticket
  IF v_resolved_ticket_id IS NOT NULL THEN
    v_note := CASE
      WHEN p_authorized THEN
        format(
          'Auth Scope: SMS/MMS Client Updates (%s)' || E'\n' || 'Method: %s' || E'\n' || '- Client authorized SMS/MMS updates and file/calendar delivery to %s.',
          COALESCE(NULLIF(trim(p_phone_raw), ''), p_phone_e164),
          COALESCE(NULLIF(trim(p_consent_method), ''), 'client_portal'),
          p_phone_e164
        )
      ELSE
        format(
          'Auth Scope: SMS/MMS Client Updates Revoked (%s)' || E'\n' || 'Method: %s' || E'\n' || '- SMS/MMS updates revoked/opted out.',
          COALESCE(NULLIF(trim(p_phone_raw), ''), p_phone_e164),
          COALESCE(NULLIF(trim(p_consent_method), ''), 'tech_revoked')
        )
    END;

    INSERT INTO public.ticket_events (
      ticket_id,
      event_type,
      note,
      status,
      metadata,
      include_in_summary
    )
    VALUES (
      v_resolved_ticket_id,
      'Client Authorization',
      v_note,
      'Successful',
      jsonb_build_object(
        'authScope', CASE WHEN p_authorized THEN 'SMS/MMS Client Updates' ELSE 'SMS/MMS Client Updates Revoked' END,
        'authMethod', CASE
          WHEN p_consent_method = 'in_person_verbal' THEN 'Verbal / Phone'
          WHEN p_consent_method = 'client_portal' THEN 'Portal Approval'
          ELSE 'SMS / Email Confirmation'
        END,
        'partiesPresent', COALESCE(v_ticket.name, v_email),
        'smsConsentStatus', v_status,
        'smsConsentMethod', p_consent_method,
        'smsPhoneE164', p_phone_e164,
        'notes', COALESCE(p_notes, ''),
        'includeInSummary', false
      ),
      false
    )
    RETURNING * INTO v_event;
  END IF;

  RETURN jsonb_build_object(
    'consent', to_jsonb(v_consent),
    'ticket', CASE WHEN v_ticket.id IS NOT NULL THEN to_jsonb(v_ticket) ELSE NULL END,
    'event', CASE WHEN v_event.id IS NOT NULL THEN to_jsonb(v_event) ELSE NULL END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_client_sms_consent(text, text, text, uuid, boolean, text, text, text, text, text) TO anon, authenticated;
