## Goal

One word, one concept, one set of tables. Everything a user collects lives in a **Channel**. A Channel has an **audience** that mirrors the tag categories already used in Tag Settings:

| Audience    | Who can see it                              | Invite code? |
| ----------- | ------------------------------------------- | ------------ |
| Personal    | Only me (default, the old "private")        | No           |
| 1-to-1      | Me + one other person I invite              | Yes          |
| Group       | Me + anyone with the code                   | Yes          |
| Public      | Anyone signed in (discoverable)             | Yes          |

"Topic", "Playlist", "Subject", "Space" disappear from the UI and the code.

## User journey (after the change)

1. Land on the calm Home — search + Add new + tray edge.
2. Open the tray → **Your channels** (personal ones pinned first), **Joined channels**, Favourites, Recent.
3. **+ New channel** → name only. Created as Personal.
4. Inside a channel, a single **Share** button opens a dialog that lets the user pick 1-to-1 / Group / Public, generates an invite code, and from that moment the channel is shared. "Make personal again" reverses it and revokes the code.
5. **Join a channel** in the tray → paste code → preview → join.
6. Play, Vault, Sanctuary, Tags all keep working — they're orthogonal to this rename.

## Database migration (single migration, then a code pass)

Backfill first, drop second — all in one migration so it's atomic.

1. Add `topics.audience text not null default 'personal'` with check `('personal','one_to_one','group','public')`. Map current rows: `visibility='private' → 'personal'`, `'shared' → 'group'` (safe default; user can re-pick).
2. Backfill `playlists` → `topics` (audience=`personal`, smart_type preserved, legacy_playlist_id set). Backfill `playlist_items` → `topic_assets`.
3. Backfill `shared_subjects` → `topics` (audience=`group`, invite_code preserved, legacy_subject_id set). Backfill `subject_tags` → `topic_tags`, `subject_subscriptions` → `topic_subscriptions`.
4. Rename `topics` → `channels` and all child tables: `topic_assets`→`channel_assets`, `topic_tags`→`channel_tags`, `topic_subscriptions`→`channel_subscriptions`. Update FKs, indexes, RLS policies, helper functions (`is_topic_owner` → `is_channel_member`, etc.), RPCs (`redeem_topic_invite` → `redeem_channel_invite`, same for preview).
5. Drop legacy tables: `playlists`, `playlist_items`, `shared_subjects`, `subject_tags`, `subject_subscriptions`.
6. Keep `visibility` column for one release as a generated mirror of `audience` so nothing crashes mid-deploy; remove in follow-up.

Counts to migrate: 4 playlists / 12 playlist_items / 6 shared_subjects / 8 subject_tags / 5 subject_subscriptions. Topic tables already populated (13/12/30/12) — preserved as-is.

## Code pass

- Rename hook `useTopics` → `useChannels`; delete `useSubjects`, `usePlaylists`. Update every call site (~25 files).
- Rename components/pages: `TopicHub` → `ChannelPage`, `TopicNavBar` → `ChannelNavBar`, `AddFilesToTopicDialog` → `AddFilesToChannelDialog`, `AddToTopicMenu` → `AddToChannelMenu`, `JoinSpaceDialog` → `JoinChannelDialog`, `PlaylistNavBar`/`AddFilesToPlaylistDialog`/`AddToPlaylistMenu`/`PlaylistView`/`Subjects`/`SubjectDetail`/`JoinSubject` removed.
- Routes: keep `/t/:slug` working (redirect-friendly) but introduce canonical `/c/:slug`. `LegacyTopicRedirect` updated to also redirect `/playlist/:id`, `/subjects/:id`, and old `/t/:slug` URLs.
- Replace the visibility toggle inside the channel editor with a **Share** dialog: audience picker (4 options with the descriptions above), copy-code button, "Stop sharing" destructive action.
- HomeTray: section labels become "Your channels" / "Joined channels"; "+ New" creates a Personal channel; Join button opens the renamed dialog.
- Kickstarter: rewrite 6 steps using "Channel" everywhere, and insert a new step 2:
   > **What's a Channel?** Any collection of stuff — notes, files, links, drawings. Keep it Personal, share it 1-to-1, with a Group, or make it Public. You choose per channel and can change your mind anytime.
- Search-and-replace pass across remaining strings ("topic", "playlist", "subject", "space") → "channel". Keep DB column `legacy_playlist_id` / `legacy_subject_id` in the migration only.

## Security

- RLS policies copied verbatim under the new names; `is_channel_owner` + `is_channel_member` replace the topic/subject pair.
- Public channels: add a new SELECT policy `audience = 'public'` so any authenticated user can view them; subscription still required for 1-to-1/group.
- Invite-code RPC remains `SECURITY DEFINER`; for public channels it auto-subscribes on first visit.
- Vault, tag-personal protection, and the "no personal tags leak through shared channels" check (`tags_have_personal`) are untouched.

## Out of scope (call out for a later pass)

- Public channel discovery page (just routing + RLS now; UI later).
- Per-member permissions inside 1-to-1 / Group (today everyone is read-only subscriber — unchanged).
- Real-time presence / chat inside channels.

## Deliverables checklist

- [ ] One migration: add audience, backfill, rename tables, drop legacy, rewrite RLS + RPCs.
- [ ] Hook/component/page renames + dead-code deletion.
- [ ] Share dialog + audience picker.
- [ ] HomeTray + Kickstarter copy rewrite with glossary step.
- [ ] Legacy URL redirects intact.
- [ ] Manual smoke: create personal → share as group → join from second account → play → vault → unshare.
