## Goal

Let users double-click a note while it's displayed in the slideshow (play mode) to instantly edit it in place, with autosave, then resume the slideshow when they're done.

## Behavior

- Single click on a note slide: no change (just reads).
- Double click on the note body: switches that slide into inline edit mode using the existing `AssetEditor` (Tiptap).
- While editing:
  - Slideshow auto-advance pauses automatically (so the slide doesn't change mid-sentence).
  - Arrow-key navigation and spacebar play/pause are suspended (so typing works normally).
  - Changes autosave every ~800ms via `updateContent`, with a small "Saving…/Saved" indicator (same pattern as `NotePreviewDialog`).
- A "Done" button (and Escape) exits edit mode, flushes any pending save, and returns to read view. Slideshow auto-advance resumes if it was playing.
- Navigating to another slide (next/prev/dot) also flushes the save and exits edit mode.
- Canvases stay read-only in play mode (full canvas editing remains on the dedicated page) — only `note` slides get this treatment. Other asset types are unchanged.

## Technical Notes

- File touched: `src/components/Slideshow.tsx`.
- Add state: `editing: boolean`, `draftHtml: string`, `saving: boolean`, `savedAt: Date | null`, plus a debounce ref.
- Reuse `useContent().updateContent` for persistence and `AssetEditor` for the editor surface (same components already used by `NotePreviewDialog`).
- In the note branch of `renderStage`, wrap the article in `onDoubleClick={() => { setDraftHtml(noteHtml); setEditing(true); }}` and render `<AssetEditor value={draftHtml} onChange={setDraftHtml} autoFocus />` when `editing` is true.
- Gate the existing keyboard handler and the auto-advance interval on `!editing`.
- On slide change (`index` effect) and on close: if `editing`, flush the debounced save and reset `editing` to false.
- Add a small top-bar affordance while editing: "Saving… / Saved" text + a "Done" button.

No schema, RLS, routing, or other component changes required.
