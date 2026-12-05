ALTER TABLE public.followup_flows ADD COLUMN IF NOT EXISTS policy_key text;

ALTER TABLE public.followup_flows DROP CONSTRAINT IF EXISTS followup_flows_policy_key_check;
ALTER TABLE public.followup_flows
  ADD CONSTRAINT followup_flows_policy_key_check
  CHECK (policy_key IS NULL OR (kind = 'smart' AND policy_key IN ('post_quote_v1')));

-- One-time tagging of the system-created post-quote flow; from now on routing reads policy_key.
UPDATE public.followup_flows AS f
SET policy_key = 'post_quote_v1'
WHERE f.kind = 'smart'
  AND f.policy_key IS NULL
  AND (
    f.name = 'Pós-cotação · política v1'
    OR EXISTS (
      SELECT 1 FROM public.followup_runs r
      WHERE r.flow_id = f.id AND r.policy_key = 'post_quote_v1'
    )
  );