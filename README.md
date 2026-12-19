# Wedding music

A shared planner for the wedding playlists, built on Apple Music.
Songs are organised by moment (cocktail, zaffe entrance, dinner, first dance, dabke, party…),
tagged by language (Lebanese/Arabic, Armenian, French, English), voted on by the team,
ordered for the DJ, and exported as a printable DJ sheet, a spreadsheet or Apple Music playlists.

## What's in it

- **One song library.** Songs land in **Unsorted**; a song can sit in several sections at once, like playlists. Any song can be flagged **Not sure**, and the Not sure bucket gathers them all.
- **Home**: what needs sorting, your votes, the sections at a glance, recommendations, activity.
- **Library, four views of the same songs**: Cards (each section opens as a playlist), Board (Trello-style, drag between sections), Table (sortable database with bulk edit), Tabs.
- **Review mode**: one song at a time, auto-plays, keep it in a section, flag it or delete it (keys 1-9, N, X, →).
- **Recommendations** under every section and on Discover (plus Apple Music charts for Lebanon, Armenia, France, UK, US).
- **DJ sheet**: sections in order with start times and notes, "not sure" songs as backups, do-not-play list; print/PDF, CSV, copy, backup.
- Everyone edits and votes. People add themselves from the link (no email).

## Deploy (Vercel, free)

1. Import this repo in Vercel. No settings needed to start: it runs in "this device only" mode.
2. Shared storage (so everyone sees the same plan): create a free Supabase project (or reuse one), run `supabase/schema.sql`, then add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in Vercel.
3. Optional:
   - `MUSIC_PASSCODE`: a share code people type once per device.
   - `LASTFM_API_KEY`: better track-level suggestions (free key at last.fm/api).
   - `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`: a MusicKit key from an Apple Developer account (99 $/year). Unlocks full-song playback for Apple Music subscribers and "Save to Apple Music" playlists. Without it, everyone gets 30-second previews and "open in Apple Music" links.

## Develop

```
npm install
npm run dev
```
