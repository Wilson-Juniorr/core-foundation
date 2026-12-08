<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

## Development and verification

- Use the existing TanStack Start, React, TypeScript, Bun, and Supabase setup.
- Install with `bun install --frozen-lockfile`. Run `bun run check` before handing off a change. It runs lint, type checking, Vitest, and a build with synthetic Supabase settings.
- For behavior changes, state what must stay true and verify the affected path and relevant failure cases. Keep WhatsApp sends, live data, and database migrations out of local checks.
- Read the relevant source before changing it. Use [PRODUCT.md](PRODUCT.md) for product scope and [docs/quality.md](docs/quality.md) for verification and review. [docs/setup.md](docs/setup.md) records the toolkit adoption and the available integrations.
- Review changes to auth, data ownership, retries, scheduling, and sending at their service and persistence boundaries. Record what was tested and what depends on a hosted environment.

## Follow-up rules

- Policy daily caps and the between-automation cooldown count "touches" (`src/lib/automation/touches.ts`): sends of the same run within 10 min, up to 3, are one touch — so a message and its 1-minute continuation are never split by the cooldown.
- WhatsApp connection status is parsed only in `src/lib/whatsapp/connection-state.ts` (tested): "disconnected" contains "connected", so disconnect must be checked first. A provider "disconnected" reply holds the follow-up action (`last_error = whatsapp_disconnected`, no attempt consumed) instead of failing the run.
- Unreadable/ambiguous commitment dates become a `date_review` commitment (responsible human) that blocks cadence until the consultant resolves it, so the agent never guesses a date.
- Validate weekday/calendar-date agreement before business-day adjustment and treat agreeing references as one commitment, preserving explicit time, to avoid contradictory or duplicate promises.
- Follow-up dates go through `src/lib/smart/business-calendar.ts` (tested): commitment due dates are pushed to the next business day (weekends + national holidays), so the agent never schedules on non-working days.
- The smart agent may only offer discounts from active `commercial_conditions` rows (injected into the decision prompt); with none, it defends value and never invents a discount.
- When the smart agent leaves and returns to a conversation is decided only by `decideReturn` in `src/lib/smart/handoff.ts` (tested): the consultant's instruction wins, then hard locks (customer awaiting reply / human promise → hold; sensitive topics never return without approval), then the AI proposal; `return.server.ts` applies it from the minute tick. The engine never prepares actions while `owner = human`.
- Attention handoff for objections / "ready to close" is decided only in `src/lib/attention/handoff-rules.ts` (tested): answered or old objections never block, the item resumes only the runs it paused, and post-quote runs are never paused by an attention item (the send policy holds them) — otherwise a handled objection freezes a client forever.
- Webhook outbound messages matching a recent automation send (same type/text, ≤3 min) are echoes, not human intervention (`isAutomationEcho`), so the agent doesn't silence itself.
- Owner alerts go to the consultant's personal WhatsApp through the durable `owner_alerts` queue (business days 08–20h, otherwise digested next morning); a disconnected WhatsApp keeps them pending without spending attempts.
- The post-quote deal sheet (stage, decider, quoted plan, temperature) lives as columns on `customer_memory`, merged only through `src/lib/ai/deal-sheet.ts` (tested): human-confirmed fields are never overwritten and empty AI readings never erase known facts.

## Post-quote execution

- Commercial situation and factual pitches are selected inside the existing decision path; the executor's quality, context-version, approval and transport guards remain authoritative, so no competing sender is introduced.
- Generic return controls must preserve explicit approval and refuse unresolved human/date/confidence locks; completing service is not evidence that a commitment was fulfilled.

- Legacy policy adoption stays unavailable until adoption and dispatch share a transactional locking protocol; a failed adoption must never mutate drafts or history.
- Stale-action recovery uses the same proven-unsent transport whitelist in selection and atomic update; filter before limiting so unresolved sends cannot starve safe drafts.
- Explicit post-quote runs use the versioned cadence module and persisted run progress; legacy runs remain opt-in unchanged.
- Context mutations use the atomic control RPC; operational decisions do not bump context, while proposal and instruction triggers do.
- Smart evaluations use expiring claims and transactional schedule insertion; logical-contact uniqueness prevents competing pending actions.
- Accepted post-quote contacts advance transactionally; uncertain attempts stay blocked until a durable message receipt confirms acceptance.
- Post-quote CRM next-action fields are separate from manual tasks; run changes synchronize them with a database trigger.
- Integration tests use isolated PGlite and fake providers; this dependency must never enter application imports.
- Post-quote opportunity selection is a pure tested selector: only open quotes; one defaults, several require explicit choice.
- Daily operation is a read-only projection of batched queries; it never schedules, sends or mutates a run.
- Follow-up UI composes the existing activation, handoff and approval controls; no parallel control paths.
- Follow-up activation has one entry ("Ativar acompanhamento"; rules in `src/lib/followup/activation.ts`, tested): the server routes by persisted `kind` + `followup_flows.policy_key`, never the flow name, to the owning engine. Activation never sends, recency never gates enrollment, a live non-classic cycle is a named conflict that is never auto-replaced, only a live classic run may be replaced (by any flow) after explicit confirmation, and post-quote with no open quote creates it in the activation — so every active flow can be enrolled without bypassing guards.
- Vague date phrases ("mais pra frente", "mês que vem"…) create a wait only via `isVagueReturnRequest` in `src/lib/smart/rules.ts` (tested): a return cue in the same sentence or the phrase as the whole answer, capped by `VAGUE_WINDOW_MAX_DAYS`; otherwise it is conversation context, so a remark about another subject never freezes the cadence.
- Legacy smart runs move to post-quote only through `adopt_legacy_post_quote_run` (row locks on the run and all its actions, CAS on `updated_at` and delivered count) called by `adoptLegacyRunToPostQuote`, one run per explicit confirmation; runs older than `LEGACY_ADOPTION_MIN_STARTED`, manual pauses, opt-outs and unresolved transports are refused untouched. The `activatePostQuote` legacy path stays fail-closed.
- Several flows may carry the same `policy_key`; activation lists one per policy (`onePerPolicy`) and post-quote always runs on the newest (dedicated, text-only) flow, so a duplicate can never route a client to the generic agent.
- A customer wait shown to the consultant comes from `loadCustomerWaitSource`; dismissing it goes through `reviewCustomerWait`, which re-plans with the shared planner and never sends.
- Activation and return read consecutive inbound messages through `loadCustomerBurstText` (fails closed on incomplete bursts), so a final acknowledgement never hides an earlier question.
- Post-quote return dates use the shared scheduling helper and intersect the consultant and flow windows; AI decides eligibility, not arbitrary extra days on top of the persisted cadence.
- Phone lookups go through `phoneVariants` (`src/lib/domain/phone.ts`, tested): WhatsApp drops the Brazilian ninth digit and an exact match splits one client into two conversations.
- Server `fetch` never uses `redirect: "error"` (the hosted runtime rejects it; media reads failed silently); use `"manual"`. Unfetched media is retried once.
- Adopting a legacy run enqueues the history analysis, so the first contact never runs on an empty memory.
- No conversations screen or in-app manual send: `/conversas` redirects to `/dashboard`, links open the client record (read-only `ConversationHistory`). Webhook ingestion and media extraction stay; the agent depends on them.
- `DialogContent`/`AlertDialogContent` own overflow (one `minmax(0,1fr)` column, max height, scroll); never override with fixed widths.
