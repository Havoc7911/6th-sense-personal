-- Migration: 20261206_client_portal_authorization.sql
-- Enables Client Portal digital authorization:
-- 1. Allows authenticated clients to update their own ticket status/accepted_at/intake on authorization
-- 2. Allows authenticated clients to insert Client Authorization events on their own tickets
-- 3. Provides SECURITY DEFINER RPC authorize_ticket_from_portal for both magic-link and email-gate portal users

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'tickets' AND policyname = 'client_authorize_own_ticket'
  ) THEN
    CREATE POLICY "client_authorize_own_ticket" ON public.tickets
      FOR UPDATE
      USING (lower(auth.jwt() ->> 'email') = lower(email))
      WITH CHECK (lower(auth.jwt() ->> 'email') = lower(email));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'ticket_events' AND policyname = 'client_insert_authorization_event'
  ) THEN
    CREATE POLICY "client_insert_authorization_event" ON public.ticket_events
      FOR INSERT
      WITH CHECK (
        event_type = 'Client Authorization'
        AND EXISTS (
          SELECT 1 FROM public.tickets
          WHERE id = public.ticket_events.ticket_id
          AND lower(email) = lower(auth.jwt() ->> 'email')
        )
      );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.authorize_ticket_from_portal(
  p_ticket_id uuid,
  p_client_email text,
  p_authorization jsonb,
  p_event_note text,
  p_event_metadata jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_event public.ticket_events%ROWTYPE;
  v_now timestamptz := now();
  v_next_intake jsonb;
BEGIN
  SELECT * INTO v_ticket
  FROM public.tickets
  WHERE id = p_ticket_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;

  IF p_client_email IS NULL OR lower(trim(v_ticket.email)) <> lower(trim(p_client_email)) THEN
    RAISE EXCEPTION 'Unauthorized: email does not match ticket';
  END IF;

  v_next_intake := COALESCE(v_ticket.intake, '{}'::jsonb)
    || jsonb_build_object(
      'authorizationStatus', 'Authorized',
      'clientAuthorization', COALESCE(p_authorization, '{}'::jsonb)
    );

  UPDATE public.tickets
  SET
    status = 'Authorized',
    accepted_at = v_now,
    intake = v_next_intake
  WHERE id = p_ticket_id
  RETURNING * INTO v_ticket;

  INSERT INTO public.ticket_events (
    ticket_id,
    event_type,
    note,
    status,
    metadata,
    include_in_summary
  )
  VALUES (
    p_ticket_id,
    'Client Authorization',
    COALESCE(NULLIF(trim(p_event_note), ''), 'Client digitally authorized service via Client Portal.'),
    'Successful',
    COALESCE(p_event_metadata, '{}'::jsonb),
    true
  )
  RETURNING * INTO v_event;

  RETURN jsonb_build_object(
    'ticket', to_jsonb(v_ticket),
    'event', to_jsonb(v_event)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.authorize_ticket_from_portal(uuid, text, jsonb, text, jsonb) TO anon, authenticated;
