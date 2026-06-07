## Refactor plan — Pixie Dust Vault unified workspace

Three phases. Each is independently shippable. I'll pause for approval before touching code.

---

### Phase 1 — Branding + terminology rename + mode-aware search

**1.1 Branding**
- `src/components/Navbar.tsx`: logo wordmark "File Studio" → "Pixie Dust Vault" (keep the existing `Sparkles` icon tile; on `sm:` and up show "Pixie Dust Vault", below `sm` show "PDV" monogram).
- `index.html`: `<title>` and meta description updated to use "Pixie Dust Vault — Where notes and ideas fly." Open Graph + Twitter tags too. Single H1 / canonical untouched (none in index.html today).
- `src/pages/Auth.tsx` and any other place the tagline / product name appears (`rg "File Studio"`): replace with the new wordmark + tagline.
- `README.md`: name + tagline line only.

**1.2 Mode rename — Whisper / Horizon**
- New hook `src/hooks/useWorkspaceMode.ts` replacing `src/hooks/useAdminMode.ts`.
  - localStorage key `admin-mode` → `workspace-mode` with values `'whisper' | 'horizon'`.
  - Migration shim on first read: if new key missing but `admin-mode` exists, map `'1'`→`'horizon'`, `'0'`→`'whisper'`, write new key, delete old.
  - API: `useWorkspaceMode()` → `{ mode, setMode, toggleMode, isWhisper, isHorizon }`.
- Update every consumer (mechanical rename + new labels):
  - `Navbar.tsx` — toggle button shows `Leaf` + "Whisper" or `ShieldCheck` + "Horizon"; tooltip copy updated.
  - `HomeTray.tsx`, `content/ContentSidebar.tsx`, `pages/TagSettings.tsx`, `pages/TagPage.tsx` — destructure rename + UI strings (including `aria-label`).
  - `hooks/useVault.tsx` — `ADMIN_MODE_KEY` → `'workspace-mode'`, listener still triggers auto-lock on any value change.
- Remove the duplicate / confusing mode-related strings flagged in the existing Navbar comment block.

**1.3 Search backend — strict mode boundaries + override**
- `src/components/GlobalSearch.tsx`:
  - Pull `useWorkspaceMode()`.
  - Add a `<Checkbox>` labelled "Search All Files" beside the input. State: `searchAll`, default `false`.
  - Filtering logic:
    - `searchAll === true` → return all results (bypass).
    - `isHorizon` → return all results.
    - `isWhisper` → exclude any file surfaced by a non-personal channel (1:1 hubs, group, public).
- New Postgres function via `supabase--migration` (security-definer, returns `setof uuid`):
  - `files_in_shared_channels()` → union of:
    - `channel_assets.file_id` where the channel's `audience` ∈ {`one_to_one`,`group`,`public`} AND the file belongs to `auth.uid()`.
    - `files.id` where the file belongs to `auth.uid()` and any of its `tags` appears in `channel_tags.tag` for a channel with `audience` ∈ {`one_to_one`,`group`,`public`}.
  - `GRANT EXECUTE ... TO authenticated`. RLS-safe (returns only caller's own file ids).
- GlobalSearch calls this RPC once when opened in Whisper + `!searchAll`, builds a `Set<string>`, filters `matchingFiles` and tag results.

---

### Phase 2 — App shell, sidebars, header, animations

**2.1 New `AppShell`**
- New files:
  - `src/components/layout/AppShell.tsx` — top header + left sidebar + right tray + main outlet.
  - `src/components/layout/AppShellContext.tsx` — exposes `{ leftOpen, rightOpen, toggleLeft, toggleRight, setRightContent }` so pages can inject contextual tray content. Default tray content = today's `HomeTray` body.
  - `src/components/layout/LeftSidebar.tsx` — Notion-style: file tree (built from `useFiles`), tag list (from `useTags`), channel selector (from `useTopics`). Phase 2 ships a minimal version reusing existing `ContentSidebar` / `TagNavBar` patterns; richer tree is a follow-up.
  - `src/components/layout/RightTray.tsx` — wraps existing `HomeTray` contents as the default body.
- Top header (single row): hamburger (left) → logo + tagline → master mode toggle (Whisper ↔ Horizon) → search button (⌘K) → Add new → Tag rules → Help → Sign out. **Exactly one** mode toggle button anywhere in the chrome.
- Animations: `transition-transform duration-200 ease-out`, `-translate-x-full` / `translate-x-full` when closed. Mobile backdrop only.

**2.2 State + persistence**
- Reuse `useSidebarCollapsed` (internal rename to `useLeftRailOpen`) for left rail.
- Reuse `useTrayOpen` for right tray. Persist right tray open state to localStorage so manual overrides survive reloads (currently in-memory).

**2.3 Wire into routing**
- `src/App.tsx`: introduce a layout route rendering `<AppShell><Outlet/></AppShell>` wrapping every protected route. `Auth`, `ResetPassword`, `NotFound` stay outside.
- Remove per-page `<Navbar/>` from `Home.tsx`, `TopicHub.tsx` (3 places), `Gallery.tsx`, `Content.tsx`, `Notes.tsx`, `TagPage.tsx`, `TagSettings.tsx`, `MoodBoard.tsx`, `Timeline.tsx`, `ListView.tsx`, `PlaylistView.tsx`, `Lesson.tsx`.
- `Content.tsx`: keep its `ContentSidebar` body but mount via `setLeftContent` slot (drop-in replacement).

**2.4 Mode-driven defaults with manual override preserved**
- `AppShell` effect with dependency array **`[mode]` only** (not run on mount or on user open/close):
  - `mode === 'horizon'` → `leftOpen=true`, `rightOpen=true`, `overloadStore.set('empire')`.
  - `mode === 'whisper'` → `leftOpen=false`, `rightOpen=false`, `overloadStore.set('sanctuary')`.
- Because the effect only fires on mode change, subsequent hamburger / shortcut / button clicks in either mode do **not** snap back. Manual override preserved exactly as spec.

---

### Phase 3 — Global shortcuts (centralised)

- New `src/hooks/useGlobalShortcuts.ts`, mounted once by `AppShell`.
- Shared `isTypingTarget(el)` guard: returns true for `INPUT`, `TEXTAREA`, `SELECT`, `[contenteditable=true]`, ProseMirror nodes (`.ProseMirror`), or any ancestor with `[data-shortcut-exempt]`. **All** bindings below short-circuit when this is true.
- Bindings:
  - `Mod+\` → `toggleLeft()`.
  - `Mod+/` → `toggleRight()`.
  - `Mod+K` → open search (moved out of `Navbar.tsx`).
  - bare `T` → open right tray (moved out of `Navbar.tsx`).
  - `Escape` → if any rail/tray is open, close it; otherwise dispatch `CustomEvent('app:escape')` for popovers/hover cards to consume. Radix dialogs already manage their own Esc.
- Remove the existing `window.addEventListener('keydown', …)` block from `Navbar.tsx` (lines 63–84) so only one global listener exists. Audit `Slideshow.tsx` (scoped to open state, fine) and `NoteCanvas.tsx` (already input-guarded, fine).

---

### Out of scope (call out before approval)
- A full Notion-style tree with drag-reorder / nested folders — Phase 2 ships a clean but minimal tree; richer interactions are a follow-up.
- Per-page contextual tray bodies — the shell exposes `setRightContent`, but wiring each page is a follow-up.
- DB schema changes beyond the one new search RPC.
- Light/dark theme work or design-token additions.

---

### Approval needed before any code changes
1. Logo: "Pixie Dust Vault" wordmark on `sm+`, "PDV" monogram below `sm` — OK? Or always show the full wordmark?
2. "Whisper" file definition: a file is whisper-only if **no** non-personal channel surfaces it (via `channel_assets` OR matching `channel_tags`). OK?
3. OK to consolidate every global shortcut (incl. `Mod+K` and bare `T`) into one hook and delete Navbar's listener?
4. OK to ship in three phases (Branding+Rename+Search → Shell → Shortcuts), or do you want everything in one drop?
