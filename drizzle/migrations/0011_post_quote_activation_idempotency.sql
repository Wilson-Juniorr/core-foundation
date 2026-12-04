CREATE UNIQUE INDEX IF NOT EXISTS followup_runs_one_live_post_quote_per_contact
ON public.followup_runs (contact_id)
WHERE policy_key = 'post_quote_v1'
  AND status IN ('active', 'paused');