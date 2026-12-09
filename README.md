# Group Wellbeing (Web + Browser Extension)

The desktop sibling of the Android app: friends join a group, pick distracting sites (Instagram, TikTok, X…) and compete on who spends the least time on them. It only measures and compares; it never blocks anything.

Two applications, one backend:

| App | What it does |
|---|---|
| `extension/` | Chrome/Edge/Brave extension. **Tracks** time on the group's sites, and has the full UI in its popup (groups, leaderboard, chat, create/join). |
| `website/` | Web app with the same screens on a bigger canvas, plus a landing page and extension download. It cannot track anything itself (a web page can't see other tabs). |
| `shared/` | Code used by both: Supabase calls, screens and styles. |
| `supabase/migrations/` | `0001_init.sql` (from the Android project) and `0002_web.sql` (web groups). |

Stack: Vite, React, TypeScript, react-router, supabase-js (auth, postgrest, realtime). Manifest V3 extension.

## How it works

- Group sites are stored as domains in the existing `group_apps.package_name` column (`instagram.com`), so all the original tables, RLS policies, leaderboard and streak logic are reused unchanged.
- `0002_web.sql` adds `groups.platform` (`android` | `web`) and a `create_web_group` function. Each client only shows its own platform's groups, because package names and domains can't be compared.
- The extension's service worker watches the active tab. Time counts only while a tracked site is in the focused browser window and the user is not idle (2 min without input). Subdomains match (`m.instagram.com`), and some presets have aliases (X also matches `twitter.com`).
- Every ~5 minutes it uploads per-day seconds to `daily_usage` and sends a heartbeat (`report_tracking`). If the extension stops reporting for 12 hours, the group sees "no signal", same as the phone.
- Only a domain and seconds are stored. URLs and page content never leave the browser.

## Requirements

- Node 20+ and npm
- A Supabase project (free tier is fine). You can reuse the Android app's project.

## Install and run

### 1. Supabase

1. Create a project at supabase.com, or open the one the Android app uses.
2. SQL editor: run `supabase/migrations/0001_init.sql` (**skip this if the Android app's project already has it**), then run `supabase/migrations/0002_web.sql`.
3. Authentication > Providers > Email: turn **off** "Confirm email".
4. Project Settings > API: copy the project URL and the **anon** key. Never put the `service_role` key anywhere in this repo.

> Prefer a clean slate? Use a new Supabase project and run both files there. Nothing else changes.

### 2. Configure

```
cp .env.example .env
```
Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Leave `VITE_SITE_URL` empty for now. One `.env` at the repo root is used by both apps.

### 3. Install dependencies

```
npm install
```

### 4. Run the website

```
npm run dev:web
```
Opens at http://localhost:5173.

### 5. Build and load the extension

```
npm run build:ext
```
Then in Chrome (or Edge/Brave):
1. Open `chrome://extensions` and turn on **Developer mode**.
2. **Load unpacked** and select the `extension/dist` folder.
3. Pin the extension, open it and sign in.

After changing code or `.env`, run `npm run build:ext` again and press the reload icon on the extension card. `npm run dev:ext` rebuilds on every save.

## Try it with two people

1. Person A signs up (website or extension), creates a group, picks sites, and presses **Start the game**.
2. Person B signs up, then **Join** with the invite code (or opens `/join/CODE` on the website).
3. Visit one of the tracked sites for a minute or two. The popup's tracker card updates live; the leaderboard updates within ~5 minutes, or immediately after reopening the popup (it syncs on sign-in, create, join and start).

You can test alone with two browser profiles, each with the extension loaded.

## Behaviour notes

- Time is only counted by the extension while the group is **active**. Before Start, the group is a lobby.
- Late joins are locked once the owner starts the game. Owners can't leave, they delete the group.
- A "clean day" needs the extension to have been running that day (it uploads 0 for days with no usage). Without a daily limit, streaks are disabled.
- Only one computer per account is supported: each upload overwrites that day's total.
- Not tracked: other browsers without the extension, incognito (unless you allow it in extension settings), and desktop apps like the Instagram app.
- Anyone can disable the extension. The group sees "no signal" after 12 hours.

## Troubleshooting

- **"Supabase is not configured"**: fill `.env` and rebuild.
- **Sign-up says email confirmation is on**: turn it off in Supabase (step 1.3).
- **"function create_web_group does not exist"**: run `0002_web.sql`.
- **Nothing is counted**: the group must be started and the site's domain must be in its list. Check the tracker card in the popup. Reload the extension after a rebuild.
- **Time doesn't appear on the leaderboard**: open the popup (triggers a sync) and wait a few seconds. The service worker logs problems in `chrome://extensions` > the extension > "service worker".

See `DEPLOY.md` to put the website online and package the extension.
