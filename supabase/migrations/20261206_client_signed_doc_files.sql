-- Migration: 20261206_client_signed_doc_files.sql
-- Allows authenticated clients to insert Signed_ document records into ticket_files
-- on their own tickets when authorizing via the Client Portal.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'ticket_files' AND policyname = 'client_insert_signed_ticket_file'
  ) THEN
    CREATE POLICY "client_insert_signed_ticket_file" ON public.ticket_files
      FOR INSERT
      WITH CHECK (
        file_name LIKE 'Signed_%'
        AND EXISTS (
          SELECT 1 FROM public.tickets
          WHERE id = public.ticket_files.ticket_id
          AND lower(email) = lower(auth.jwt() ->> 'email')
        )
      );
  END IF;
END $$;
