# Running the backend on AWS Amplify

Status: **prepared and tested locally, never deployed.** Render (`https://joanna-api.onrender.com`)
is the live service and nothing here changes it. No values or secrets belong in this file.

Target: app `joanna-api`, the new Amplify (`amplify.jsonc`, `aws amplifygen3`), Basic plan,
Mumbai `ap-south-1`. The older Amplify Hosting (`amplify.yml`) is a separate, pay-as-you-go product.

## What the code does, and how it fits

| Looked for | Found | On Amplify |
| --- | --- | --- |
| Telegram bot | None, on any branch | Nothing to move |
| Scheduled jobs | In-process timers: seed circles at start, delete recordings over 60 days old every 6 h | Off. `POST /internal/maintenance` does both, for an outside scheduler |
| Background work | Push messages and country saved after the reply | Finished before the reply |
| WebSockets | None inbound | Not supported, not needed |
| Python | `edge-tts` command for the free voices | Replaced by `src/edge-node.ts` |
| Files on disk | Temporary MP3s for `edge-tts` only | None written |
| Database | Supabase over HTTPS (tables, sign-in, `prayers` storage). No `DATABASE_URL`, no Drizzle | Unchanged. No Amplify backend is created |
| Memory-only state | Rate limits, "already being made" checks, short caches | Kept per server copy, so limits are looser |

## Limits

- **60 seconds per request, fixed.** The listener then gets an error, but the server keeps running and
  still saves its work. Request bodies: 6 MB.
- Basic, per month, **shared by every Amplify app in the account**: 1M requests, 100 GB transfer,
  5 vCPU-hours and 400 GB-hours of compute (builds included). It has no overages to turn on: past a
  limit, the app pauses until the next cycle.
- Variables: 4 KB in total.

## Open problems before any cutover

1. **Slow prayers.** Voice alone, measured from a development machine: about 25 s for a 650-word night
   prayer and 64 s for the 1,800-word sleep reading, plus the time Claude takes to write. The first
   sleep prayer each night in each language and voice will pass 60 s. Later ones reuse the saved
   reading. Night prayers are close to the limit. The fix is to start the job, answer at once and let
   the app ask for the result, which needs an app release. Or keep `/api/prayers` on Render.
2. **Installed apps and sent invite links use `joanna-api.onrender.com`** (`eas.json`), so Render has to
   stay until an app update has reached people.
3. **Maintenance** needs a scheduler once Render stops, for example Supabase `pg_cron` with `pg_net`.
4. Not yet known, needs a real deployment: whether Microsoft's free voices answer from AWS Mumbai, and
   whether the visitor's country header reaches the server. Without it, crisis help shows the general list.

## Variables (names only)

| Name | |
| --- | --- |
| `ANTHROPIC_API_KEY` | Required, secret |
| `SUPABASE_URL` | Required |
| `SUPABASE_SERVICE_ROLE_KEY` | Required, secret |
| `APP_STORE_URL` | Same as Render |
| `REVENUECAT_SECRET_KEY` | Secret. Same as Render, if set there |
| `ANTHROPIC_MODEL`, `TTS_VOICE` | Same as Render |
| `ADMIN_KEY` | Secret. Only for the `/admin/reports` page |
| `MAINTENANCE_KEY` | Secret, new. Only when Render stops |
| `PREMIUM_VOICE`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | Only if Render sets `PREMIUM_VOICE`; ElevenLabs is unused otherwise |

Copy any other optional name set on Render (see `.env.example` and `src/tts.ts`).

Leave out: `PORT` (Amplify sets it), `NODE_ENV` (not needed), and `DATABASE_URL`, `GROQ_API_KEY`,
`OPENAI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `JOANNA_ADMIN_KEY`, which this code never reads.

A preview with the real Supabase values **writes to the live database**. A separate Supabase project
avoids that.

## Create a preview from your computer

Needs AWS CLI v2 (latest) and Node 22 or later. Uses the `preview` environment only, and without a
connected repository, pushes don't use up the shared build allowance.

```bash
cd backend
aws login --region ap-south-1
aws amplifygen3 app list
aws amplifygen3 create
aws amplifygen3 var set ANTHROPIC_API_KEY --secret -e preview   # asks for the value, hidden
aws amplifygen3 deploy                                          # preview; prints the address
```

`app list` must not already show a `joanna-api`. Set the other variables the same way, leaving out
`--secret` for plain ones. Variables apply from the next deploy.

## Check a preview

`/health`, `/`, `/privacy`, `/api/bible/books` and `/sounds/rain.mp3` should answer 200. Then time one
prayer of each kind in the app pointed at the preview address, and read
`aws amplifygen3 logs get -e preview`.

## Undo

Render is untouched, so there is nothing to switch back. `aws amplifygen3 app delete --app joanna-api`
removes the Amplify app for good.
