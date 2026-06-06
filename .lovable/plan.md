## The problem you're describing

Three separate things tangled together:

1. **The Home page bombards you.** Every topic, every smart collection, all stacked in front of you the moment you log in.
2. **Terminology drift.** We've been saying "channels", "topics", "hubs", "brackets", "playlists" — and they're mostly the same thing wearing different costumes. Your brain is right to be confused.
3. **No onboarding.** You built a sophisticated system (Sanctuary/Admin, Vault, statuses, channels) and there's no gentle introduction to it.

Here's the elegant fix.

---

## 1. The new Home — "Just dive in"

Strip the front page down to almost nothing. One breath, one action.

```text
       Good evening, Lou.
       Take your time.

   ┌─────────────────────────────┐
   │  🔍  What's on your mind?   │   ← search + capture in one
   └─────────────────────────────┘

         [ + Add something new ]

              ───── ⌄ ─────         ← tiny "open tray" handle
```

That's it. No topic grid. No favourites tile. No library count. Just you, a search box, and a capture button.

Everything else lives in a **Tray** that slides up from the bottom (or in from the side on desktop) when you pull the handle or press `T`. The tray is where Favourites, All Files, Pinned Topics, and Recent live — and **you choose** what shows there and in what order (drag to reorder, star to pin, hide what you don't want).

The tray remembers its state. Closed by default for a calm landing. If you ever want it open by default, one toggle in settings flips that.

## 2. Rename "channels" → "Spaces", once and for all

Right now we have:
- **Topics** (the actual DB table — your groupings of files)
- **Channels / Brackets** (the four privacy buckets — Personal / 1:1 / Group / Public)
- **Hubs** (what we called 1:1 topics in the spec)
- **Playlists** (legacy, redirects to topics)

Single vocabulary going forward:

| You see          | What it actually is                                                |
|------------------|--------------------------------------------------------------------|
| **Space**        | A topic — any group of files you've made (replaces "topic"/"playlist"/"hub" in the UI) |
| **Sanctuary**    | Your private Personal Workspace bracket — only you ever see it    |
| **Shared Space** | A Space you've made `visibility = shared` and invited someone to  |
| **Vault**        | The locked / blurred files protected by your PIN                  |

So: **to "subscribe to a channel" = redeem an invite code to a Shared Space.** That's the same `redeem_topic_invite` RPC we already have — we just surface it properly. I'll add a visible **"Join a shared space"** button (with an invite-code field) inside the tray and inside Add New, so it stops being hidden.

## 3. First-run Kickstarter guide

A 5-step gentle walkthrough that runs once on first login (and is re-openable from a `?` button in the navbar). Not a modal wall of text — a soft floating card that highlights one element at a time:

1. **"This is your search & capture."** Anything you type here finds existing notes or starts a new one.
2. **"Add new = everything."** Upload, link, write, draw — one button.
3. **"Pull the tray for your stuff."** Favourites, your Spaces, recent items.
4. **"Sanctuary vs Admin."** Toggle in the top right. Sanctuary hides every shared space; Admin shows everything.
5. **"Vault for secrets."** Lock any tag or file; unlock with your PIN; auto-relocks after 5 min.

Progress saved in `localStorage` (`kickstarter-done: 1`). One sentence per step, a "Skip" link always visible, never blocks the UI.

## 4. What changes, file by file (technical)

- **`src/pages/Home.tsx`** — strip down to greeting + search button + Add New button + a `<HomeTray />` handle. Remove the inline topics grid and smart-collection tiles.
- **`src/components/HomeTray.tsx`** *(new)* — bottom-sheet on mobile (use existing `Drawer` from vaul), side-sheet on desktop (use `Sheet`). Sections: Pinned Spaces, Favourites, All Files, Recent, Join a shared space. Drag handles + star to pin/unpin per section. Layout persisted to `localStorage` (`home-tray-layout`).
- **`src/hooks/useHomeTray.ts`** *(new)* — tiny store for open-state + section order + which sections are hidden.
- **`src/components/Kickstarter.tsx`** *(new)* — 5-step floating coach-mark sequence. Triggered on first load when `localStorage.kickstarter-done` is missing; re-openable via a `?` icon added to `Navbar`.
- **`src/components/JoinSpaceDialog.tsx`** *(new, thin)* — invite-code input → calls the existing `redeem_topic_invite` RPC → toast + navigate to the space. Wired into the tray and `AddNewDialog`.
- **Copy pass** across `Navbar`, `AddNewDialog`, `ContentSidebar`, `TopicHub`, `Home`: every visible "Topic"/"Playlist"/"Hub"/"Channel" string becomes "Space" (or "Shared Space" where privacy matters). DB tables stay as-is — purely a label change.
- **No DB migrations.** All four "brackets" already exist via `tags.category` (`personal` / `one_to_one` / `group` / `public`) and the Sanctuary/Admin toggle already filters them. No schema work needed for this round.

## 5. What I am NOT doing in this pass

- Not changing the privacy model, RLS, or status logic — that's solid.
- Not touching the Vault behaviour — only adding it to the Kickstarter copy.
- Not removing topics from anywhere else — `ContentSidebar`, `/t/:slug`, search all keep working. Home is the only page getting the calm treatment.

---

Approve this and I'll build it. If you'd rather the tray opens from the side instead of the bottom on desktop, or you want a different word than "Space", say so before I start and I'll bake it in.