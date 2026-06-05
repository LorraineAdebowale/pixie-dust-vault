# Channel-Based Tagging Overhaul

Restructure the existing tag/topic system into a four-bracket channel architecture with an Admin Focus toggle and gear-aware visibility (Quick = live, Full Write = staged).

## 1. Data model (one migration)

Add a `category` column to `public.tags` so every tag belongs to one of four brackets:

```text
category enum: 'one_to_one' | 'group' | 'public' | 'personal'
default: 'personal'
```

- No destructive changes — existing tags default to `personal` and can be re-bracketed from the new sidebar.
- Files keep their existing `tags text[]` array — multi-channel membership is already supported (adding a tag never removes others). We only need to make sure the UI surfaces this as "pin to channel" rather than "move".
- Files already have `status: 'draft' | 'published'`. We re-use it as the Draft/Live switch — no schema change needed.
- RLS on `files` already filters subscribers to `status = 'published'` only, so students never see drafts. No policy change needed.

## 2. Channel admin sidebar (Tag Settings page)

Rebuild `src/pages/TagSettings.tsx` around the four brackets:

```text
┌─ Sidebar ────────────────────────────┐
│  [ Admin Mode  ●━━ ]   Sanctuary     │
│  ──────────────────────────────────  │
│  👥 1:1 Hubs              (3)  +     │
│     • Sam                            │
│     • Priya                          │
│  🏫 Group Channels        (2)  +     │
│     • AQA English Lit 2026           │
│  📢 Public Libraries      (1)  +     │
│     • Marketing Core                 │
│  🧘 Personal Workspace    (4)  +     │
│     • Reading list                   │
└──────────────────────────────────────┘
```

- Each tag row shows count of files + a dropdown to re-categorise.
- "+" creates a new tag pre-set to that bracket.

## 3. Admin Focus toggle (Sanctuary Mode)

- Persisted in `localStorage` (`admin-mode` boolean, default `true`).
- ON: all four brackets render.
- OFF: only 🧘 Personal Workspace renders; the other three brackets are removed from the DOM (not just collapsed) so the sidebar literally strips down.
- Also gates the `ContentSidebar` library grouping so the main Content page hides work tags in Focus mode.

## 4. Two-gear visibility

- **Quick Create** (`AddNewDialog` quick paths — upload, link, quick note): inserts `status: 'published'` immediately. No publish step. Adding a channel tag = live.
- **Full Write** (`Content.tsx` editor opened via "Write" / new note / new canvas): inserts `status: 'draft'`. Metadata panel gains a single `Draft ⇄ Live` `Switch` (shadcn) — no separate publish button anywhere.
- Remove the existing publish CTA from the editor toolbar.

## 5. Draft badges (admin only)

In `FileCard.tsx`, when `file.status === 'draft'` and the viewer is the owner, show a small amber "Draft" pill on the thumbnail corner. Students never see drafts (RLS already enforced).

## 6. Filtering reassurance

- `useFiles` already returns only what RLS permits, so students naturally see published-only files in their subscribed channels.
- Add a one-line subtitle on the admin TagSettings page summarising what each bracket means, so the user has a visual confirmation of the privacy boundary.

## Files touched

- New migration: `tags.category` column + check constraint
- `src/pages/TagSettings.tsx` — full rebuild
- `src/hooks/useTags.ts` — expose/update `category`
- `src/components/content/ContentSidebar.tsx` — respect Admin Mode
- `src/components/Navbar.tsx` — small Admin Mode indicator
- `src/components/AddNewDialog.tsx` — quick paths force `status: 'published'`
- `src/pages/Content.tsx` — full-write defaults to `draft`, adds Draft/Live Switch in metadata, removes publish button
- `src/components/FileCard.tsx` — Draft badge for owner
- `src/hooks/useFiles.ts` — pass `status` through (already does)
- New: `src/hooks/useAdminMode.ts` — tiny localStorage hook

## Out of scope (for this pass)

- Migrating existing `topics` table into the new brackets — the channel system here is built on `tags`, which is what the sidebar/library already uses. Topics remain for now and can be retired in a follow-up if desired.
- Per-channel subscriber management UI (existing topic-subscription flow still works for shared tags).

Confirm and I'll implement.
