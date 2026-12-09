# Deploying

Three pieces: Supabase (backend, already set up per `README.md`), the website (static files) and the extension (a zip).

## 1. Website

The site is a static build, so any static host works. Vercel is the simplest.

### Order matters
`VITE_*` values are baked in at build time. Set them before building.

### Option A: Vercel
1. Push this repo to GitHub.
2. In Vercel: **Add New > Project**, import the repo.
3. Settings:
   - Root Directory: *(repo root)*
   - Install Command: `npm install`
   - Build Command: `npm run build`
   - Output Directory: `website/dist`
4. Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_SITE_URL` (your final URL, e.g. `https://group-wellbeing.vercel.app`, no trailing slash).
5. Deploy. `website/vercel.json` already rewrites all paths to `index.html` so `/join/CODE` links work.

`npm run build` also builds the extension and zips it to `website/public/wellbeing-extension.zip`, so the site's **/install** page can offer it as a download.

### Option B: Netlify
Same settings: build command `npm run build`, publish directory `website/dist`, and the same environment variables. `website/public/_redirects` handles the route rewrite.

### Option C: build locally and upload
```
npm run build
```
Upload the contents of `website/dist` to any static host. It must serve `index.html` for unknown paths (SPA fallback).

### Supabase settings for production
- Authentication > URL Configuration: set **Site URL** to your deployed URL. (Email confirmation stays off, so no redirect links are used, but keep it correct.)
- Free projects pause after a week of inactivity. Open the dashboard before a demo.

## 2. Extension

### Share as a zip (works today, no store)
After `npm run build` with the final `.env` (including the deployed `VITE_SITE_URL`):
- `website/public/wellbeing-extension.zip` is the file users download from `/install`.
- They unzip it and use **Load unpacked** at `chrome://extensions`.

Rebuild and redeploy the site whenever the extension changes, so the zip stays current. Users must reload the extension after replacing the folder.

### Publish on the Chrome Web Store (optional)
1. Create a developer account at https://chrome.google.com/webstore/devconsole (one-time $5 fee).
2. Bump `version` in `extension/public/manifest.json` for every upload.
3. Run `npm run build:ext` and upload `website/public/wellbeing-extension.zip`.
4. Fill in the listing. You'll need a privacy statement: only the domain and seconds spent on the group's chosen sites are stored, along with the account email and display name. Justify the permissions: `tabs` (read the active tab's hostname), `idle` (stop counting when away), `alarms` (periodic sync), `storage` (local counters and session).
5. Review usually takes a few days. Once approved, point the install page and README to the store listing.
Edge Add-ons accepts the same zip.

## 3. Release checklist

- [ ] `0001_init.sql` and `0002_web.sql` applied to the production Supabase project
- [ ] Email confirmation off
- [ ] `.env`/Vercel variables use the **anon** key (never `service_role`)
- [ ] `VITE_SITE_URL` set to the final URL and the project rebuilt
- [ ] Sign up two accounts, create a group, join via `/join/CODE`, start it, visit a tracked site, confirm the time shows on the leaderboard
