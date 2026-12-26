# Instructions for coding agents

Before making changes, read `docs/CODEX_HANDOFF.md`. It contains the BIMPulse project history, architecture, tested Revizto Grabber behaviour, Supabase/Vercel status, known risks, and the next validation steps.

Project-specific rules:
- Preserve the tested Revizto Grabber 6.4 extraction/navigation behaviour. Do not rewrite it without a demonstrated defect and explicit user direction.
- Inspect the current repository and database/function implementation before proposing changes; this handoff is a historical snapshot and may need reconciliation with current HEAD.
- Clearly distinguish verified behaviour from code that is merely implemented or awaiting user testing.
- Do not expose, commit, or print private Grabber tokens, service-role keys, or other secrets.
- When changing the iOS Shortcut Grabber, provide a complete ready-to-paste JavaScript script if the user requests code; do not provide partial fragments.
- Keep source comments (Revizto/ACC) distinct from BIMPulse internal comments and preserve internal approval/status fields during source sync.
- Prefer the smallest safe change. Do not introduce regressions or silently change storage keys, schemas, or queue semantics.
- Do not claim that a deployment or end-to-end import succeeded unless verified.
