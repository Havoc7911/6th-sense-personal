-- Add accepted_at column to public.quotes so quote-to-ticket conversion
-- and client portal authorization timestamps persist cleanly.
ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS accepted_at timestamptz;

NOTIFY pgrst, 'reload schema';
