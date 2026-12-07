-- Troca transacional de um ciclo inteligente antigo para a política pós-cotação.
-- Trava o ciclo e TODAS as suas ações (mesmas linhas que o envio atualiza), de modo
-- que a troca e o envio nunca se intercalam. Qualquer recusa não altera nada.
CREATE OR REPLACE FUNCTION public.adopt_legacy_post_quote_run(
  p_run uuid,
  p_user uuid,
  p_expected_updated_at timestamptz,
  p_expected_done integer,
  p_min_started timestamptz,
  p_now timestamptz,
  p_next timestamptz,
  p_reason text,
  p_responsible text,
  p_status text,
  p_smart_state text,
  p_opportunity uuid,
  p_stage uuid,
  p_title text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  r public.followup_runs;
  done integer;
  last_at timestamptz;
  cancelled integer;
  opp uuid;
BEGIN
  SELECT * INTO r FROM public.followup_runs WHERE id = p_run AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'adoption:not_found'; END IF;
  IF r.policy_key IS NOT NULL THEN RAISE EXCEPTION 'adoption:already_adopted'; END IF;
  IF r.started_at < p_min_started THEN RAISE EXCEPTION 'adoption:too_old'; END IF;
  IF NOT (r.status = 'active' OR (r.status = 'paused' AND r.smart_state = 'needs_human'
          AND r.stop_reason IS DISTINCT FROM 'post_quote_manual_pause')) THEN
    RAISE EXCEPTION 'adoption:not_eligible';
  END IF;
  IF r.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'adoption:changed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.followup_flows f
                 WHERE f.id = r.flow_id AND f.user_id = p_user AND f.kind = 'smart') THEN
    RAISE EXCEPTION 'adoption:not_eligible';
  END IF;
  IF EXISTS (SELECT 1 FROM public.contact_preferences p
             WHERE p.contact_id = r.contact_id AND (p.do_not_contact OR p.automation_allowed = false)) THEN
    RAISE EXCEPTION 'adoption:opt_out';
  END IF;
  IF EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = r.contact_id AND c.is_archived) THEN
    RAISE EXCEPTION 'adoption:archived';
  END IF;

  PERFORM 1 FROM public.scheduled_actions a WHERE a.flow_run_id = r.id FOR UPDATE;
  -- Só segue com transporte comprovadamente sem envio em curso; o resto exige reconciliação.
  IF EXISTS (
    SELECT 1 FROM public.scheduled_actions a
    WHERE a.flow_run_id = r.id AND (
      a.status = 'processing'
      OR a.send_state IN ('started', 'uncertain')
      OR (a.status <> 'sent' AND coalesce(a.send_state, 'rejected') <> 'rejected')
      OR (a.status <> 'sent' AND a.send_state IS NULL AND a.send_started_at IS NOT NULL)
    )
  ) THEN
    RAISE EXCEPTION 'adoption:uncertain_send';
  END IF;

  -- Contatos reais: envios aceitos; mensagem e continuação em até 10 min contam uma vez.
  SELECT count(*) FILTER (WHERE s.prev IS NULL OR s.executed_at - s.prev > interval '10 minutes'),
         max(s.executed_at)
  INTO done, last_at
  FROM (
    SELECT a.executed_at, lag(a.executed_at) OVER (ORDER BY a.executed_at) AS prev
    FROM public.scheduled_actions a
    WHERE a.flow_run_id = r.id AND a.status = 'sent' AND a.executed_at IS NOT NULL
  ) s;
  done := coalesce(done, 0);
  IF done <> p_expected_done THEN RAISE EXCEPTION 'adoption:changed'; END IF;
  IF done >= 8 THEN RAISE EXCEPTION 'adoption:cycle_full'; END IF;

  opp := coalesce(p_opportunity, r.opportunity_id);
  IF opp IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.opportunities o
                   WHERE o.id = opp AND o.user_id = p_user AND o.contact_id = r.contact_id
                     AND o.status = 'open') THEN
      RAISE EXCEPTION 'adoption:opportunity';
    END IF;
  ELSE
    IF p_stage IS NULL OR NOT EXISTS (SELECT 1 FROM public.pipeline_stages s
                                      WHERE s.id = p_stage AND s.user_id = p_user) THEN
      RAISE EXCEPTION 'adoption:opportunity';
    END IF;
    INSERT INTO public.opportunities (user_id, contact_id, pipeline_stage_id, title, status)
    VALUES (p_user, r.contact_id, p_stage, coalesce(nullif(btrim(p_title), ''), 'Cotação'), 'open')
    RETURNING id INTO opp;
  END IF;

  UPDATE public.scheduled_actions
  SET status = 'cancelled', last_error = 'post_quote_adoption'
  WHERE flow_run_id = r.id AND status IN ('scheduled', 'needs_approval', 'blocked', 'stale');
  GET DIAGNOSTICS cancelled = ROW_COUNT;

  UPDATE public.followup_runs
  SET policy_key = 'post_quote_v1', policy_version = 1, policy_activated_at = p_now,
      opportunity_id = opp, contacts_done = done, last_contact_accepted_at = last_at,
      next_contact_at = p_next, next_contact_reason = p_reason,
      next_contact_responsible = p_responsible,
      next_evaluation_at = CASE WHEN p_responsible = 'human' THEN p_next ELSE p_now END,
      status = p_status::public.followup_run_status, smart_state = p_smart_state,
      paused_at = CASE WHEN p_status = 'paused' THEN coalesce(r.paused_at, p_now) ELSE NULL END,
      deadline_at = NULL
  WHERE id = r.id;

  RETURN jsonb_build_object('run_id', r.id, 'contacts_done', done, 'cancelled', cancelled,
                            'opportunity_id', opp);
END $$;

REVOKE ALL ON FUNCTION public.adopt_legacy_post_quote_run(uuid, uuid, timestamptz, integer, timestamptz, timestamptz, timestamptz, text, text, text, text, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adopt_legacy_post_quote_run(uuid, uuid, timestamptz, integer, timestamptz, timestamptz, timestamptz, text, text, text, text, uuid, uuid, text) TO authenticated, service_role;