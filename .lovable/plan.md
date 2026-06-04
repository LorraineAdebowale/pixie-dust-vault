# Merge "Cherish Shelf Gallery" remix → master

## What the remix actually changed

Good news: the remix added **one feature** plus some **security hardening**. Everything is additive — no destructive SQL, no schema removals, no data rewrites. Your existing users, files, topics, tags, and uploads stay exactly as they are.

### New feature — Tag Inheritance Rules
You define "child → parent" tag rules once (e.g. `blood brothers` → `paper 1`, `english literature`). After that, anywhere a new asset is created (quick note, upload, link, bulk upload), the parent tags are auto-applied in the background. There's also a text scanner that detects known child-tag names inside note titles/text.

### Files added
- `src/hooks/useTagRules.ts` — manage rules + helpers (`expandWithParents`, `detectTagsInText`)
- `src/pages/TagSettings.tsx` — admin UI at `/settings/tags`
- New table `tag_inheritance_rules` + RPC `expand_tags_with_parents(uuid, text[])`

### Files modified to use the feature
- `src/App.tsx` — adds `/settings/tags` route
- `src/components/AddNewDialog.tsx` — runs detect + expand on quick-add
- `src/components/UploadZone.tsx` — expands tags via RPC on bulk upload
- `src/hooks/useFiles.ts` — expands tags via RPC on note/canvas creation

### Security hardening (5 small migrations, all safe)
- Tightens `subject_subscriptions` / `topic_subscriptions` INSERT policies (subscription must reference a real shared row)
- Tightens shared-storage policy to require `status = 'published'`
- Fixes `slugify()` search_path
- Re-grants `EXECUTE` on internal helper functions to `authenticated` (the remix went through a revoke/restore cycle — we'll apply only the net result, not the in-between churn)
- Adds `files`, `asset_tags`, `tags` to the realtime publication

### Confirmed NOT changed
- No `package.json` dependency changes
- No edge function changes (`auto-tag` is identical)
- No design system / index.css changes
- No destructive SQL (no `DROP`, no `DELETE`, no `ALTER ... DROP COLUMN`)

## Step-by-step merge (you'll approve each step)

I'll do these in order, pausing after each so you can spot-check before moving on.

### Step 1 — Apply the new database table (safe, additive)
One migration that creates `tag_inheritance_rules` (with RLS + grants) and the `expand_tags_with_parents` RPC. No existing rows touched.

### Step 2 — Apply the security-hardening migration (safe, additive)
One consolidated migration covering: tightened subscription INSERT policies, published-only storage policy, `slugify` search_path fix, and adding `files`/`asset_tags`/`tags` to realtime. We'll skip the remix's revoke-then-restore churn and just apply the final state.

### Step 3 — Add the new frontend files
Copy `useTagRules.ts` and `TagSettings.tsx` into the project, register the `/settings/tags` route in `App.tsx`.

### Step 4 — Wire the rules into existing creation flows
Update `AddNewDialog.tsx`, `UploadZone.tsx`, and `useFiles.ts` to call `expandWithParents` / `expand_tags_with_parents` so new assets automatically inherit parent tags. Existing behaviour is unchanged for users who never create a rule.

### Step 5 — Verify in the preview
Open `/settings/tags`, add a sample rule (e.g. `blood brothers` → `english literature`), then create a quick note with that tag and confirm the parent tag is applied. Confirm existing files/topics still load.

## Technical details

- Both new migrations follow the project rules: `CREATE TABLE` → `GRANT` → `ENABLE RLS` → `CREATE POLICY`, with `service_role` granted on the new table.
- `expand_tags_with_parents` is `SECURITY DEFINER` with `SET search_path = public` and uses a recursive CTE — cycle-safe via `UNION` (not `UNION ALL`).
- The frontend integration uses the RPC server-side for upload/note creation (so it works even before the rules cache loads) and the local `expandWithParents` for instant in-UI feedback.
- No changes touch `auth.users`, `files`, or storage objects — your data and accounts are untouched.

## What I'm NOT doing
- Not copying any data rows from the remix (you confirmed master data wins).
- Not touching the design system, dependencies, or any other unrelated file.
- Not re-running the remix's revoke-then-restore migrations; we apply only the net result.

Approve this plan and I'll start with Step 1.
