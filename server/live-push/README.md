# Ratb live-push

Starts the iPhone prayer countdown (a Live Activity) **20 minutes before each prayer**, even when Ratb is
closed, and ends it 5 minutes after the prayer comes in. iOS only lets a server start a Live Activity
(push-to-start, iOS 17.2+), so this small server does it.

- Runs on **Cloudflare Workers** with one **Durable Object** per iPhone (free plan is enough).
- The app sends a push token and the next 7 days of prayer times (names and alert text already in the
  user's language). No location, no account. See `src/index.js` for the routes.
- iOS 18+: the start push asks iOS to wake Ratb with the countdown's own token, so the server can end it
  on time. On iOS 17.2–17.x the countdown says "Time for salah" until Ratb is next opened or iOS removes it.

## One-time setup (about 15 minutes)

1. **Apple push key**: developer.apple.com → Certificates, IDs & Profiles → **Keys** → **+** →
   name it "Ratb push", tick **Apple Push Notifications service (APNs)**, Continue → Register →
   **Download** the `AuthKey_XXXXXXXXXX.p8` file (you can only download it once) and note the **Key ID**.
2. **Cloudflare account**: sign up free at dash.cloudflare.com.
3. On your computer, in this folder:
   ```
   npm install
   npx wrangler login
   npx wrangler secret put APNS_KEY      # paste the whole .p8 file contents
   npx wrangler secret put APNS_KEY_ID   # the 10-character Key ID
   npx wrangler secret put APP_KEY       # any long random string
   npx wrangler deploy
   ```
   `wrangler deploy` prints the URL, like `https://ratb-live-push.<you>.workers.dev`.
4. In the app's `app.json`, set `expo.extra.livePush` to that URL and the same APP_KEY:
   ```json
   "livePush": { "url": "https://ratb-live-push.<you>.workers.dev", "key": "<APP_KEY>" }
   ```
   and build a new version with EAS. (Until the URL is set, the app still shows the countdown in the
   20-minute window whenever it is open; it just can't start it while closed.)

Check it is up: open `https://ratb-live-push.<you>.workers.dev/health` → `{"ok":true}`.
Logs: `npx wrangler tail`.

## Test

`node test.mjs` runs the server logic against a fake Durable Object and a fake Apple push service.
