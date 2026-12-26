# BIMPulse — Codex Project Handoff

Last updated: 2026-12-26  
Repository: https://github.com/skairovs-cmyk/BIMPulse  
Default branch: `main`

> This document is the durable project handoff for Codex. It consolidates the relevant decisions, architecture, tested behaviour, current implementation status, known risks, and working rules from the BIMPulse development conversations. It is not a verbatim export of every chat message.

## 1. What BIMPulse is

BIMPulse is an issue-management workspace for BIM Coordinators and MEP engineers. The goal is to centralise coordination issues from different sources (initially Revizto, later ACC) while keeping source-specific data and workflows intact.

The app should eventually support:
- A unified issue centre with source-aware data.
- Issue metadata: source, external ID, title, stamp/type/status, assignee, reporter/created-by, original creation date, tags, level, room/zone.
- Original source comments with author and timestamp, kept distinct from BIMPulse internal team comments.
- Issue photos and comment attachments.
- Filtering/sorting by source, status, creator/reporter, assignee, created date, level/zone, etc.
- Internal review/approval workflow separate from the source platform's status. Internal approval may later be used to update the Revizto status, but must not be conflated with it.
- Dark UI, practical desktop/mobile behaviour, and eventually a browser extension for data capture.

Revizto and ACC have different data structures. Do not force them into a single brittle source parser. Keep source adapters and preserve raw source payloads.

## 2. Working rules — important

The user has experienced repeated regressions from successive Grabber versions. Follow these rules strictly:

1. **Do not break working extraction.** Grabber 6.4 is the last version with successful user-side tests. Preserve its extraction/navigation logic unless a demonstrated defect requires a targeted change.
2. **Do not send patches or fragments when a complete script is requested.** The user runs a full JavaScript payload in an iOS Shortcut action named “Run JavaScript on Webpage”. Supply a complete, ready-to-paste script when changing the Grabber.
3. **Do not claim live testing unless it actually happened.** The assistant cannot validate the Revizto DOM from the user's authenticated Safari session. The user runs the test and returns JSON output.
4. **Avoid speculative rewrites.** First inspect the current repository and relevant code, identify the exact issue, then make the smallest safe change.
5. Keep version numbers and storage keys explicit. Do not silently reuse a prior queue/storage key if the data schema or behaviour changes.
6. Do not mark an issue as processed until its Supabase upload succeeds. Failed uploads must remain retryable and must not be silently skipped.
7. Preserve internal approval/status fields when updating an issue from source data.
8. Keep original Revizto comments separate from BIMPulse internal comments. Do not duplicate source comments in the UI.
9. Never put service-role keys, private tokens, or other secrets in GitHub files, browser-visible code, or this handoff. The Grabber token is private configuration and should not be printed or committed.
10. Before modifying app UI or data schema, inspect the current `index.html`, Supabase function and SQL schema. Do not assume the repo still matches an old chat snapshot.

## 3. Current data capture: Revizto Grabber 6.4

### Environment and workflow

- Source: authenticated Revizto Web issue tracker, opened in Safari on iPhone.
- Execution: iOS Shortcuts → “Run JavaScript on Webpage” → copy/return JSON.
- Project ID: `877950`.
- Current tested approach: process one issue per run, selecting the next unprocessed issue from the already-loaded list. It does not automatically scroll through the entire issue list.
- Queue state is stored in browser `localStorage`.
- The current issue tracker view contained roughly 100 loaded issues while the overall project showed about 859 issues. The Grabber only processes issues available in the loaded DOM; it does not magically fetch all 859.

### Confirmed 6.4 behaviour

User-side tests confirmed:
- One issue per execution.
- Automatically selects the next unprocessed issue from loaded rows.
- Queue persists in localStorage.
- Comments are searched across the full document, not only inside `issue_details`.
- Comment attachment filtering uses the issue-specific path pattern:
  `/.static/issues/<issueId>/comments/`
- Avatars, empty upload placeholders and wrapper duplicates are excluded.
- JSON output format is `BIMPulse-Revizto`, with `issues: [issue]`, metadata, comments, `rev_comments`, photos and related payload fields.

### DOM selectors observed in Revizto

Issue rows:
- `[data-test="issue-tracker-issue"]`
- `[data-test-id="issue_item__item"]`

Row ID:
- `.content-area__id .id`
- `data-test-value`

Title:
- `[data-test="issue-tracker-issue-title"]`

Issue details and metadata:
- `[data-test-id="issue_details"]`
- `[data-test-id="tracker_info"]`

Comments:
- `[data-test-id="issue_comment__item"]`
- `[data-test-comment-uuid]`
- Text: `[data-test="issue-tracker-comment-text"]`
- Author: `[data-test-id="ws_truncate_auto__item"]`
- Date group: `.comments-group-date`
- Time: `.time` / `time`

Attachments:
- `[data-test-id="issue_comment_file"]`
- `[data-test-id="ws_image"]`

### Successful sample tests

**Issue 878 — Critical Cooling**
- Two comments extracted (markup-created event plus user comment).
- One real photo extracted.
- Reporter: Bartosz Kwiecinski / Willers.
- Assignee: Robert Gajevskis / Zauner.
- Created: 18/12/2026.
- Level B1; room CORRIDOR [DC.B1.COR.17].

**Issue 892 — Sprinkler**
- Three comments extracted (markup-created event plus two user comments).
- One real photo extracted.
- Reporter/assignee: Stefanie Fuchs / CAD Fuchs.
- Created: 22/12/2026.
- Level 01; room STAIR F [DC.01.STR.05].
- User comment text included “aCHTUNG sPRINKLER ZU NAHE” and “und in Sperrzone”.
- Comment UUIDs were distinct.

Known minor limitation: in 6.4, comment `authorCompany` and `dateText` can be null, although raw event details may contain company information (e.g. CAD Fuchs). Issue creation date is extracted correctly. Do not destabilise the parser just to fill optional fields without a reproducible test case.

Historical versions 3.x–6.3 were iterative debugging versions. Important lessons:
- Early versions sometimes matched only one or two visible IDs or reported zero processed items.
- A later diagnostic showed 14 candidate image nodes for one issue, but only 3 nodes represented 2 unique real markup files; the rest were avatars, an empty upload zone and wrapper duplicates.
- The robust attachment filter must be issue/comment-path-aware and deduplicate real files.
- Comments may not be descendants of the issue details panel; scan the document and associate comments with the selected issue carefully.

## 4. Supabase integration

Supabase project ref:
`lgygmgthomfrzvpieomy`

Workspace ID:
`01117a2e-d374-498e-8c49-7a037c22febe`

Revizto source project ID:
`877950`

### Database and cleanup

- Test Revizto issue records were cleaned from `public.issues`; the verification query returned zero remaining issue rows immediately after cleanup.
- Before cleanup, `public.comments` and `public.tasks` had zero rows.
- The cleanup was limited to test issue data; users, workspace, profile and settings were not deleted.
- A one-time browser local-cache cleanup marker was added to the app for key `bimpulse.v3.issues`, marker `bimpulse.cleanup.test-imports.20261226`. It was intended to clear stale local test issue cache once, not repeatedly.

### Ingest Edge Function

Function name:
`revizto-grabber-ingest`

Endpoint:
`https://lgygmgthomfrzvpieomy.supabase.co/functions/v1/revizto-grabber-ingest`

Status at handoff: deployed ACTIVE, version 2, `verify_jwt=false`.

The function:
- Validates a private `x-bimpulse-token` header by SHA-256 hashing it and matching an active token record.
- Checks workspace and source project restrictions.
- Accepts payloads with `format: "BIMPulse-Revizto"`, `source: "Revizto"`, `projectId`, and `issues: [...] `.
- Has a batch limit of 20 issues.
- Upserts to `public.issues` using external ID `Revizto:<issueId>`.
- Preserves internal status and approval fields by omitting those fields from source update payloads.
- Stores the raw source payload, including comments/events and Grabber version.
- Populates `photo_urls` from issue photos and comment attachments.
- Upserts original source comments separately to `public.comments` with stable external IDs:
  `Revizto:<issueId>:<comment-uuid>`.
- Stores comment source as `revizto`, plus author and external creation timestamp where available.
- Also stores `external_id` and `external_created_at` inside `source_payload.rev_comments` to allow the frontend to deduplicate source comments against rows in `public.comments`.

Token storage:
- Table: `public.grabber_api_tokens`.
- RLS enabled; ordinary anon/authenticated access revoked; service role is used by the Edge Function.
- Stores token hashes, not plaintext tokens.
- Token is scoped to the workspace and project and labelled “Revizto iOS Grabber 6.4”.
- **Do not expose or regenerate the token casually. Do not add its value to this repository or documentation.** If the user needs a new token, create it securely and update their private Shortcut configuration.

Source code path in GitHub:
`supabase/functions/revizto-grabber-ingest/index.ts`

The function source was committed and deployed. README was also updated to document the endpoint/comment sync.

Relevant commits recorded in the previous handoff:
- Edge Function source: `c0c2aa0d9b28892b847e1e3c18f6e8c72c68075b` (subsequently updated with latest v2 source; inspect current branch for actual HEAD).
- README: `7907a35a4d5a987862171199c643abd231eedea6`.

**Important:** Deployment was completed, but a successful end-to-end ingestion from the user's iPhone/Safari has NOT yet been confirmed. Do not report the pipeline as proven until the user runs the Grabber and the database is checked.

## 5. Grabber 6.4 → Supabase delivery change

The latest proposed complete Grabber script adds a delivery step after extraction:
- POST the bundle to the Edge Function.
- Headers include `Content-Type: application/json`, Supabase publishable `apikey`, and private `x-bimpulse-token`.
- Queue item is marked done only after the Edge Function reports success.
- A failed upload is recorded as failed and remains retryable; extracted JSON is returned for diagnosis.
- Extraction and issue-selection logic from 6.4 should remain unchanged.

This integration was provided to the user as a full replacement Shortcut script, but **has not yet been tested on the user's device**. The most recent project state is therefore “implementation supplied, end-to-end test pending”, not “confirmed working”.

Potential issues to diagnose only if the user reports failure:
1. Confirm the publishable key used in the script matches the current app key; a previous assistant may have inferred it from repository HTML, so verify before relying on it.
2. Safari may block a direct fetch to Supabase due to page CSP or CORS. Edge Function CORS was configured to allow `x-bimpulse-token`, `apikey`, `authorization`, `content-type`, and `x-client-info`, with POST/OPTIONS and wildcard origin. If blocked, consider moving the HTTP POST to the iOS Shortcut “Get Contents of URL” action rather than changing extraction.
3. Verify that the comments upsert conflict target `workspace_id,external_id` has a matching unique constraint/index.
4. Inspect the live `public.issues` and `public.comments` rows after a test; verify no duplicate comments and that photos/metadata persist.
5. Confirm app `loadCloud` behaviour and local-cache fallback after the one-time cleanup.

## 6. Vercel deployment status

Vercel project:
`bimpulse`

Deployment URL:
`https://bimpulse-bice.vercel.app`

A production deployment was created directly from inline files:
`dpl_5MnBm41S52L45LaDBrNxSkjqAx5H`

The deployment was inspected and the one-time local-cache cleanup marker was present. However, GitHub auto-deployment was not configured/confirmed at the time. Do not assume a new GitHub commit automatically updates the live Vercel deployment. Check project Git integration and latest deployment before telling the user the site is updated.

## 7. App and UX decisions

- Dark theme.
- BIMPulse is an issue centre for BIM coordinators and MEP engineers, not merely a raw import viewer.
- Revizto comments should be shown as original/source comments and distinguished from internal BIMPulse team discussion.
- Internal approval is a separate BIMPulse workflow. It should not overwrite the source platform's status.
- Issue details drawer should be easy to close on mobile; user requested swipe-right close and a better-positioned close control.
- Existing UI had a search field that worked while category/filter buttons were not all interactive. Treat this as a known UX defect to inspect, not as a reason to rewrite the whole interface.
- ACC and Revizto data fields differ; retain source labels and source payloads.

## 8. Current position and next actions

At the time this document was written (2026-12-26):
- Revizto DOM extraction is proven by user tests at Grabber 6.4 for individual issues, comments and photos.
- Supabase schema/token/Edge Function v2 have been prepared and deployed.
- A full Grabber 6.4 + Supabase delivery script has been supplied to the user.
- End-to-end upload from iPhone Safari to Supabase is still awaiting the user's test result.
- The app has a Vercel deployment, but GitHub auto-deploy is not confirmed.
- The next task is to verify one controlled test issue end-to-end, not to create another Grabber rewrite.

Recommended safe sequence:
1. Read the current repository files and compare them with this handoff.
2. Check current Git branch/HEAD and inspect `index.html`, `README.md`, `supabase/functions/revizto-grabber-ingest/index.ts`, and relevant schema/migrations.
3. Wait for or request the user's output from the first integrated Grabber test. If already available in the conversation, use it rather than asking again.
4. If upload fails, diagnose the exact response/error. Do not change extraction logic unless extraction output itself is wrong.
5. After one successful upload, verify the issue row, comment rows, photo URLs and frontend rendering; test retry/deduplication.
6. Only after ingestion is stable, proceed with broader UX or ACC adapter work.

## 9. Instructions for Codex when continuing

You are joining an existing project with a long debugging history. Do not restart the design or invent a new architecture before inspecting what exists.

Start by reading this file and the current source. Report:
- What is actually present in the repository now.
- Any differences between repository state and this handoff.
- What is verified versus merely implemented/proposed.
- The smallest next step to validate the current pipeline.

Do not modify production code until the user has agreed on the next change or has explicitly asked you to implement it. Preserve all working behaviour and explain the impact of every change.


## 10. UI stability and theme work — 2026-12-26

A user reported that the Issue Radar appeared to disappear after opening an issue or changing filters. Investigation confirmed:
- The issue detail drawer is an overlay above the list; it intentionally covers the list while open. It now has a prominent close control in the header, supports Escape to close, and uses a more balanced desktop/mobile presentation.
- Filtering can legitimately return zero matches. The empty state now offers a Clear filters action.
- The shared render path had no error boundary. A rendering exception could leave the list looking blank. Rendering is now wrapped so an error is logged and a visible recovery message is shown rather than silently failing.
- The app boot path previously removed the local issue cache once using the `bimpulse.cleanup.test-imports.20261226` marker. This one-time deletion was removed from the proposed patch so a new UI build cannot unexpectedly erase the browser's local issue cache. The existing storage keys remain unchanged.
- Cached and cloud issue arrays are normalized defensively for photos, source comments, team comments and custom fields.
- The table had eight headings but nine cells per row. The missing Team status heading was added.
- The Account button now routes signed-in users to Workspace settings instead of reopening the sign-in dialog.
- A persistent light/dark theme switch was added. Light theme is the default in this branch; the selected theme is stored separately as `bimpulse.theme`.

Work is isolated on branch `fix/issue-radar-resilience-theme`. A Vercel preview deployment was created from the branch's current `index.html`:
- Preview: `https://bimpulse-aqb4zg7kv-bimp-ulse.vercel.app`
- Deployment: `dpl_ErTdTga8Hp1CUpcwCYHCgYGE5wv1`
- State: READY
- JavaScript syntax check: passed using Node 24 against the served preview HTML.
- DOM smoke test using Happy DOM: passed for initial issue rendering, no-match filter state, Clear filters, issue drawer open/close, and both theme toggles.
- Vercel runtime logs: no records in the preview deployment's queried window. This does not capture client-side browser errors.

Not yet verified: authenticated live Supabase session in a real browser, real production user's browser cache, cross-device behaviour, and a full visual/accessibility pass. The preview has no production alias and has not been promoted. Do not deploy to Production until the preview has been reviewed and the user explicitly approves the release. Revizto Grabber 6.4 and Supabase ingest function were not changed.
