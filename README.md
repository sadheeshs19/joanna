# Joanna — Bedtime Prayer & Bible

A personal prayer app: every night Joanna speaks a prayer with your name, your family's names and your open prayer requests.

- `src/` — the Expo (SDK 58) iOS app
- `backend/` — Joanna's own API (Fastify on Render + Supabase), separate from Already

## What's built

| Area | Screens / pieces |
| --- | --- |
| Onboarding | Welcome → your name + family → intentions + tradition → sample prayer + paywall |
| Home | Tonight's prayer, morning blessing, today's verse, Pray now (type your situation or tap a moment) |
| Player | Generated prayer audio, soundscapes, sleep timer, lock-screen controls, crisis help screen |
| Journal | Open / answered requests, invite to pray, mark answered with a note, "people prayed" counts |
| New request | Who it's for, date, visibility (just me / family / public), unspoken request, include tonight |
| Bible | Starter KJV passages, tap a verse → share card |
| Verse cards | Parchment or night style, square or story size, shared as an image |
| Family | People in your prayers, who prayed along, invite family to the app |
| Settings | Name, morning reminder time, subscription, erase data |
| Backend | Prayer writing (Claude) + speech (edge-tts) + storage, invite links, the web page family opens, "I prayed" counts |

## Setup, in order

### 1. Supabase (new project, just for Joanna)
1. Create a project at supabase.com.
2. SQL editor → run `backend/supabase/schema.sql`. It creates the tables and the public `prayers` storage bucket.
3. Copy the project URL and the **service role** key (Settings → API).

### 2. Backend on Render
1. Push this folder to a new GitHub repo (for example `sadheeshs19/joanna`).
2. Render → New → Blueprint → pick the repo. It reads `backend/render.yaml`.
3. Fill in `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
4. Put soundscape MP3s in `backend/public/sounds/` (rain, ocean, bells, 432hz). Already's files work.
5. Point **joannaprayer.com** at the Render service (Render → Settings → Custom domain, then add the CNAME / A records it shows in Hostinger DNS). Invite links use `joannaprayer.com/p/...`.

### 3. RevenueCat
1. New project "Joanna", add the iOS app (`com.joannaprayer.app`).
2. In App Store Connect create subscriptions: yearly $49.99 and monthly $9.99, both with a 7-day free trial.
3. RevenueCat: entitlement **premium**, attach both products, make an offering with the two packages (Annual, Monthly).

### 4. The app
```bash
cp .env.example .env   # fill in API URL, invite base and RevenueCat key
npm install
npx eas-cli@latest build --profile development --platform ios   # first time; RevenueCat needs a dev build
npx expo start --dev-client
```
In development, premium features are unlocked so you can test without buying.

Release: `npx eas-cli@latest build --platform ios --profile production --auto-submit`

## Before launch checklist
- [ ] Replace the Expo placeholder icon and splash in `assets/` with Joanna's icon
- [ ] Privacy policy at joannaprayer.com/privacy (the app links to it)
- [ ] Listen to 10+ generated prayers per tradition and adjust the prompt in `backend/src/prayer.ts`
- [ ] Try a warmer voice (`TTS_VOICE`) or a premium TTS
- [ ] Test the crisis screen: type something like "I don't want to live" in Pray now
- [ ] App Store listing: "Joanna: Bedtime Prayer & Bible" / "Your Family, Covered in Prayer"

## Later (v1.1)
- Family circles (join code, shared feed, Family plan) — `circle_id` is already in the schema
- Full KJV Bible
- Android build (tab icons need Android drawables)
