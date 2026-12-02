# Vibesync

A responsive chat and social app built with vanilla HTML, CSS and JavaScript. Supabase handles email/password authentication and stores profiles, friend relationships, message history, match requests and game session records.

## Run it

Open `index.html` in a browser, or serve the folder with any static web server. The interface starts in a local preview mode with sample people and conversations. Sign up or log in to use the connected Supabase data.

## Connect Supabase

The Supabase project URL and publishable key are configured in `app.js`. In the Supabase dashboard:

1. Run [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor.
2. Enable email/password under Authentication → Providers. Set the site URL and redirect URLs to your local or deployed site. Confirm email can remain enabled.
3. The latest schema adds profiles, social requests, groups, shared activity, messages, reactions, game sessions, game participants and voice call signaling to `supabase_realtime`. If you are already deployed, rerun the schema to create the new tables, policies and publication changes.
4. For scheduled expiration, enable `pg_cron`, then run the `cron.schedule` statement documented in the SQL file. Requests also expire when the request page is opened.

## What is included

- Email/password registration, login and unique usernames.
- Username edits throttled to once every 15 days, enforced in the database.
- Friend requests, a 24-hour expiry, accept/decline, friend list and removal.
- One-to-one chats, unread counts, incoming message ordering, profile names, bios and statuses.
- One-to-one voice calls with friends and Vibe matches. Calls use direct WebRTC routes with STUN assistance and deliberately do not configure TURN relays; calls end with a clear message if a direct route cannot connect. HTTPS and microphone permission are required.
- Match Vibe requests guarded by a server-side 50-message minimum.
- One active Vibe Sync per person, enforced with database locking; either partner can end it while keeping chat history.
- Live Ludo and Math Duel for Match Vibe partners; friend arcade games include Connect Four, Guess the Word, Memory Match, Skribbl.io, Who's Most Likely To, Truth or Dare, and Tic-Tac-Toe. Friend rooms support up to four players, except Tic-Tac-Toe (two), can accept invites while active, and handle room departures with a five-second close for two-player rooms or a freed seat in larger rooms.
- Realtime profile/status, friendship, request, group, shared-plan and game-session updates, with a short polling fallback.
- Per-chat pin, mute and archive controls, with All, Unread and Archived filters.
- In-chat text search, quoted replies, emoji reactions and browser emoji insertion.
- Read receipts from message `read_at` timestamps.
- Persistent per-chat nicknames, colour themes, and quiet hours.
- Messages pinned for your own reference, plus block and report controls.
- Edit and remove your own messages from the conversation.
- Shared to-do items and polls in a one-to-one chat.
- Group chats with friend-only membership and live group messages.
- Group invitations, owner/moderator roles, member removal, and member leave controls.
- Friend birthdays and the date your friendship began.
- Ranked polls in group conversations, with vote scores and poll history.
- Shareable profile cards with QR codes.
- A persistent shared journal timeline for one-to-one chats.

These features use the Supabase database and Realtime without paid media storage or external APIs. After adding them to an existing database, rerun the updated `supabase/schema.sql`. In Supabase, add `public.group_messages` and `public.vibe_matches` to the `supabase_realtime` publication for live group messages and Vibe Sync changes.

The current game interface is a playable local prototype. Persisted, synchronized two-player moves need the game session/event RPC handlers and Realtime game channel enabled in a deployed project; the schema already includes game session and event tables for that integration.
