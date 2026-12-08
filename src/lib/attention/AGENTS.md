# src/lib/attention

- Attention handoff for objections / "ready to close" is decided only in `src/lib/attention/handoff-rules.ts` (tested): answered or old objections never block, the item resumes only the runs it paused, and post-quote runs are never paused by an attention item (the send policy holds them) — otherwise a handled objection freezes a client forever.
