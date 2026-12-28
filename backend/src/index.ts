import formbody from '@fastify/formbody';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { createClient } from '@supabase/supabase-js';
import Fastify, { type FastifyRequest } from 'fastify';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderInvitePage, renderNotFound } from './invite-page.js';
import { adventNight, guessNight } from './advent.js';
import { registerCircles, removeCircleAudio, seedOfficial } from './circles.js';
import { registerFamily } from './family.js';
import { afterReply, countryOf, listenAddress, onAmplify, proxyTrust } from './host.js';
import { languageOf, MOMENTS, sharedContext, writePrayer, writeSleepReading, type PrayerContext, type PrayerKind } from './prayer.js';
import { crisisResponse, looksLikeCrisis } from './safety.js';
import { isExpoToken, prayedMessage, sendPush } from './notify.js';
import { renderHome, renderPrivacy, renderSupport, renderDeleteAccount, renderCommunity } from './site.js';
import { isRcUser, isSubscriber, subscriptionCheckOn, trustOldApps } from './subscription.js';
import { premiumVoiceConfigured, providerFor, speak, styleFor, voiceChoice, type Provider, type VoiceChoice } from './tts.js';

// Accept the project URL with or without a trailing /rest/v1/ or slash.
const SUPABASE_URL = (process.env.SUPABASE_URL ?? '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const APP_STORE_URL = process.env.APP_STORE_URL ?? '/';
const BUCKET = 'prayers';

const db = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_SERVICE_ROLE_KEY || 'missing', { auth: { persistSession: false } });

const app = Fastify({ logger: true, trustProxy: proxyTrust(), bodyLimit: 64 * 1024 });
await app.register(formbody);
await app.register(rateLimit, { global: false });
await app.register(fastifyStatic, {
  root: join(dirname(fileURLToPath(import.meta.url)), '..', 'public'),
  prefix: '/',
  maxAge: '7d',
  setHeaders: (res) => res.header('access-control-allow-origin', '*'),
});

function deviceOf(req: FastifyRequest) {
  const id = req.headers['x-device-id'];
  if (typeof id !== 'string' || !/^dev_[a-z0-9]{8,64}$/i.test(id)) return null;
  return id;
}

// Country per phone, for app analytics: only the two-letter code the network in front of us adds,
// saved with the random device identifier. The IP address is never saved.
const countrySeen = new Map<string, string>();
app.addHook('onRequest', async (req) => {
  const device = deviceOf(req);
  const country = countryOf(req);
  if (!device || !country || !/^[A-Z]{2}$/.test(country) || country === 'XX' || country === 'T1') return;
  if (countrySeen.get(device) === country) return;
  if (countrySeen.size > 50_000) countrySeen.clear();
  countrySeen.set(device, country);
  await afterReply(
    db
      .from('device_countries')
      .upsert({ device_id: device, country, updated_at: new Date().toISOString() })
      .then(({ error }) => {
        if (error) {
          countrySeen.delete(device);
          req.log.warn({ err: error }, 'Could not save the country');
        }
      }),
  );
});

function newToken() {
  return randomBytes(9).toString('base64url'); // 12 url-safe characters, hard to guess
}

app.get('/health', async () => ({ ok: true }));

registerCircles(app, { db, deviceOf });
registerFamily(app, { db, deviceOf });
// On Amplify many copies start and stop all day, so this is part of /internal/maintenance instead.
if (!onAmplify) seedOfficial(db).catch((err) => app.log.error({ err }, 'Could not save the ready-made prayer circles'));

// ---- Website ----------------------------------------------------------------
const page = (html: () => string) => async (_req: FastifyRequest, reply: import('fastify').FastifyReply) =>
  reply.type('text/html; charset=utf-8').header('cache-control', 'public, max-age=300').send(html());
app.get('/', page(renderHome));
app.get('/privacy', page(renderPrivacy));
app.get('/support', page(renderSupport));
app.get('/delete-account', page(renderDeleteAccount));
app.get('/community', page(renderCommunity));

// ---- Prayers -------------------------------------------------------------

// How long a night or morning prayer is reused when the same person opens it again.
const CACHE_HOURS = 16;
// Most new prayers one install can create in 24 hours (reopening a saved one doesn't count).
const DEVICE_DAILY_CAP = Number(process.env.DEVICE_DAILY_CAP ?? 10);
// Most premium-voice prayers across everyone in 24 hours; after that the free voice is used.
const PREMIUM_VOICE_DAILY_CAP = Number(process.env.PREMIUM_VOICE_DAILY_CAP ?? 200);

type PrayerResult = { kind: PrayerKind; script: string; audioUrl: string | null; cached?: boolean; safety?: ReturnType<typeof crisisResponse> };
const inFlight = new Map<string, Promise<PrayerResult>>();

// The long sleep prayer ends with a scripture reading that is the same for everyone tonight in a
// language and voice, so it is written and recorded once and saved.
const sleepInFlight = new Map<string, Promise<{ script: string; audio: Buffer }>>();
async function sleepReading(day: string, lang: string, provider: Provider, choice: VoiceChoice, log: FastifyRequest['log']) {
  const base = `shared/sleep/${day}-${lang}-${provider}-${choice}`;
  const key = base;
  const running = sleepInFlight.get(key);
  if (running) return running;
  const job = (async () => {
    const [{ data: txt }, { data: mp3 }] = await Promise.all([db.storage.from(BUCKET).download(`${base}.txt`), db.storage.from(BUCKET).download(`${base}.mp3`)]);
    if (txt && mp3) return { script: await txt.text(), audio: Buffer.from(await mp3.arrayBuffer()) };
    const script = await writeSleepReading(lang, day);
    const spoken = await speak(script, provider !== 'edge', (err) => log.error({ err }, 'Premium voice failed for the sleep reading'), lang, choice, 'sleep');
    // Only keep it when it matches the voice it was meant for, so the two parts sound the same.
    if (spoken.voice === provider) {
      await db.storage.from(BUCKET).upload(`${base}.mp3`, spoken.audio, { contentType: 'audio/mpeg', upsert: true });
      await db.storage.from(BUCKET).upload(`${base}.txt`, Buffer.from(script), { contentType: 'text/plain; charset=utf-8', upsert: true });
    }
    return { script, audio: spoken.audio, voice: spoken.voice };
  })();
  sleepInFlight.set(key, job);
  job.finally(() => sleepInFlight.delete(key)).catch(() => {});
  return job;
}

// ---- Shared prayers: written and recorded once, heard by many --------------------------
// Free Advent nights (one per night), the morning blessing (one per day) and the six "Pray now"
// moments (one per week), for each language, tradition and voice. Saved in storage under shared/.
const sharedInFlight = new Map<string, Promise<{ script: string; audioUrl: string }>>();
async function sharedPrayer(
  name: string,
  lang: string,
  tradition: string,
  choice: VoiceChoice,
  premiumVoice: boolean,
  write: () => Promise<string>,
  log: FastifyRequest['log'],
) {
  const pathFor = (provider: Provider) => `shared/${name}-${lang}-${tradition}-${provider}-${choice}`;
  const want = providerFor(premiumVoice, lang);
  const base = pathFor(want);
  const running = sharedInFlight.get(base);
  if (running) return running;
  const job = (async () => {
    const url = (path: string) => db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    const { data: txt } = await db.storage.from(BUCKET).download(`${base}.txt`);
    if (txt) return { script: await txt.text(), audioUrl: url(`${base}.mp3`) };
    const script = await write();
    const style = name.startsWith('advent') ? 'bedtime' : 'day';
    const spoken = await speak(script, want !== 'edge', (err) => log.error({ err }, 'Premium voice failed for a shared prayer'), lang, choice, style);
    // Saved under the voice it was really read in (the premium voice can fall back to the free one).
    const path = pathFor(spoken.voice);
    await db.storage.from(BUCKET).upload(`${path}.mp3`, spoken.audio, { contentType: 'audio/mpeg', upsert: true });
    // The text goes last: a shared prayer counts as ready only once its audio is there.
    if (spoken.voice === want) await db.storage.from(BUCKET).upload(`${path}.txt`, Buffer.from(script), { contentType: 'text/plain; charset=utf-8', upsert: true });
    return { script, audioUrl: url(`${path}.mp3`) };
  })();
  sharedInFlight.set(base, job);
  job.finally(() => sharedInFlight.delete(base)).catch(() => {});
  return job;
}

/** Monday of this week, YYYY-MM-DD: the "Pray now" moments get a new prayer each week. */
function weekOf(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
}

app.post<{ Body: { kind: PrayerKind; situation?: string; day?: string; voice?: string; premium?: boolean; shared?: boolean; sample?: boolean; context: PrayerContext } }>(
  '/api/prayers',
  { config: { rateLimit: { max: 30, timeWindow: '1 hour', keyGenerator: (req) => deviceOf(req) ?? req.ip } } },
  async (req, reply) => {
    const device = deviceOf(req);
    if (!device) return reply.code(400).send({ error: 'Missing device id' });
    const { kind, situation, context, day } = req.body ?? ({} as never);
    if (!['night', 'morning', 'now', 'sleep', 'kids'].includes(kind) || !context) return reply.code(400).send({ error: 'Bad request' });
    if (kind === 'kids' && !context.child?.name?.trim()) return reply.code(400).send({ error: 'Choose a child to pray for' });
    // Only subscribers hear the premium voice. Older app versions don't say, so they keep it.
    // With REVENUECAT_SECRET_KEY set, an app that sends its RevenueCat id is checked with RevenueCat.
    const rcUser = req.headers['x-rc-user'];
    const subscriber = await isSubscriber(req.body?.premium !== false, rcUser);
    const choice = subscriber ? voiceChoice(req.body?.voice) : 'joanna';
    if (kind === 'now' && !situation?.trim()) return reply.code(400).send({ error: 'Tell us what is happening' });

    const country = countryOf(req);
    // 1–24 December: tonight's prayer follows "24 Nights to Christmas". Older app versions don't send the day.
    const advent = kind === 'night' ? adventNight(typeof day === 'string' ? day.slice(0, 10) : guessNight()) : null;
    // The first prayer at the end of setup (app 1.2.2 and later): a one-minute sample, kept apart from tonight's full prayer.
    const sample = kind === 'night' && req.body?.sample === true;
    const hash = createHash('sha256')
      .update(JSON.stringify([kind, context, kind === 'now' ? situation : null, typeof day === 'string' ? day.slice(0, 10) : null, advent?.night ?? null, choice === 'joanna' ? null : choice, ...(sample ? ['sample'] : [])]))
      .digest('hex')
      .slice(0, 32);

    // Prayers that are the same for everyone: recorded once and reused.
    const night = typeof day === 'string' ? day.slice(0, 10) : guessNight();
    const lang = languageOf(context);
    const tradition = ['catholic', 'protestant', 'christian'].includes(context.tradition) ? context.tradition : 'christian';
    const common = sharedContext({ tradition, language: lang });
    const moment = kind === 'now' && MOMENTS.includes((situation ?? '').trim()) ? (situation ?? '').trim() : null;
    let premiumVoice = premiumVoiceConfigured && subscriber;
    if (premiumVoice) {
      const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString();
      const { count: used } = await db.from('prayer_audio').select('id', { count: 'exact', head: true }).in('voice', ['elevenlabs', 'google']).gte('created_at', dayAgo);
      premiumVoice = (used ?? 0) < PREMIUM_VOICE_DAILY_CAP;
    }
    try {
      if (kind === 'night' && advent && req.body?.shared === true && !subscriber) {
        const p = await sharedPrayer(`advent-${night}`, lang, tradition, choice, premiumVoice, async () => (await writePrayer('night', common, undefined, advent)).script, req.log);
        return { kind, ...p, shared: true };
      }
      if (kind === 'morning') {
        const p = await sharedPrayer(`morning-${night}`, lang, tradition, choice, premiumVoice, async () => (await writePrayer('morning', common)).script, req.log);
        return { kind, ...p, shared: true };
      }
      if (moment) {
        const slug = moment.toLowerCase().replace(/[^a-z]+/g, '-');
        const p = await sharedPrayer(`now-${slug}-${weekOf()}`, lang, tradition, choice, premiumVoice, async () => (await writePrayer('now', common, moment)).script, req.log);
        return { kind, ...p, shared: true };
      }
    } catch (err) {
      req.log.error({ err }, 'Shared prayer failed; making a personal one instead');
    }

    // Tonight's prayer (or this morning's) was already made: play it again instantly.
    if (kind !== 'now') {
      const since = new Date(Date.now() - CACHE_HOURS * 3600_000).toISOString();
      const { data: hit } = await db
        .from('prayer_audio')
        .select('script, audio_path, crisis')
        .eq('device_id', device)
        .eq('kind', kind)
        .eq('context_hash', hash)
        .gte('created_at', since)
        .not('audio_path', 'is', null)
        .not('script', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (hit?.script && hit.audio_path) {
        return {
          kind,
          script: hit.script as string,
          audioUrl: db.storage.from(BUCKET).getPublicUrl(hit.audio_path as string).data.publicUrl,
          cached: true,
          ...(hit.crisis ? { safety: crisisResponse(country) } : {}),
        };
      }
    }

    // The same prayer is already being made (for example, prepared in the background): wait for that one.
    const key = `${device}:${hash}`;
    const running = inFlight.get(key);
    if (running) return running;

    const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString();
    // Without a subscription, only what is free: the first bedtime prayer, Christmas night and one
    // "Pray now" a day (shared Advent and morning prayers are served above). Apps that don't send their
    // RevenueCat id are left as they were while TRUST_OLD_APPS is on.
    if (subscriptionCheckOn && !subscriber && (isRcUser(rcUser) || !trustOldApps)) {
      let free = false;
      if (kind === 'night') {
        const { count: before } = await db.from('prayer_audio').select('id', { count: 'exact', head: true }).eq('device_id', device).neq('kind', 'now');
        free = (before ?? 0) === 0 || night.slice(5) === '12-25';
        // The 1-minute sample at the end of setup is free once per phone, even on a phone that heard
        // prayers before (an earlier install, or someone who went through setup again).
        if (!free && sample) {
          const { count: samples } = await db
            .from('prayer_audio')
            .select('id', { count: 'exact', head: true })
            .eq('device_id', device)
            .like('audio_path', `${device}/night-sample-%`);
          free = (samples ?? 0) === 0;
        }
      } else if (kind === 'now') {
        const { count: today } = await db.from('prayer_audio').select('id', { count: 'exact', head: true }).eq('device_id', device).eq('kind', 'now').gte('created_at', dayAgo);
        free = (today ?? 0) === 0;
      }
      if (!free) return reply.code(402).send({ error: 'This prayer is part of Joanna Premium.' });
    }
    const { count: mine } = await db.from('prayer_audio').select('id', { count: 'exact', head: true }).eq('device_id', device).gte('created_at', dayAgo);
    if ((mine ?? 0) >= DEVICE_DAILY_CAP) return reply.code(429).send({ error: 'You have reached today\'s limit of new prayers. Please come back tomorrow.' });

    const job = (async (): Promise<PrayerResult> => {
      const preCrisis = kind === 'now' && looksLikeCrisis(situation);
      const { script, crisis } = await writePrayer(kind, context, situation, advent, { sample });

      let audioUrl: string | null = null;
      let fullScript = script;
      try {
        const premium = premiumVoice;
        let spoken = await speak(script, premium, (err) => req.log.error({ err }, 'Premium voice failed; using the free voice'), lang, choice, styleFor(kind));
        if (kind === 'sleep') {
          // The personal opening, then tonight's shared scripture reading, as one recording in one voice.
          let reading = await sleepReading(night, lang, spoken.voice, choice, req.log);
          if ('voice' in reading && reading.voice !== spoken.voice) {
            spoken = await speak(script, false, undefined, lang, choice, styleFor(kind));
            reading = await sleepReading(night, lang, 'edge', choice, req.log);
          }
          spoken = { ...spoken, audio: Buffer.concat([spoken.audio, reading.audio]) };
          fullScript = `${script}\n\n${reading.script}`;
        }
        const path = `${device}/${kind}${sample ? '-sample' : ''}-${Date.now()}.mp3`;
        const { error } = await db.storage.from(BUCKET).upload(path, spoken.audio, { contentType: 'audio/mpeg', upsert: false });
        if (error) throw error;
        audioUrl = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
        await db.from('prayer_audio').insert({
          device_id: device,
          kind,
          audio_path: path,
          // "Pray now" is private: its words are never saved.
          script: kind === 'now' ? null : fullScript,
          context_hash: hash,
          crisis: Boolean(preCrisis || crisis),
          voice: spoken.voice,
        });
      } catch (err) {
        req.log.error({ err }, 'Audio failed; returning text only');
      }

      return { kind, script: fullScript, audioUrl, ...(preCrisis || crisis ? { safety: crisisResponse(country) } : {}) };
    })();
    inFlight.set(key, job);
    job.finally(() => inFlight.delete(key)).catch(() => {});
    return job;
  },
);

// ---- Cleaning up -------------------------------------------------------------
// Personal recordings are deleted after 60 days (the phone keeps its own copy of any prayer it
// played). Shared recordings and circle prayers are not touched here.
const KEEP_DAYS = Number(process.env.KEEP_AUDIO_DAYS ?? 60);
async function cleanOldAudio() {
  const before = new Date(Date.now() - KEEP_DAYS * 24 * 3600_000).toISOString();
  for (let round = 0; round < 20; round++) {
    const { data: old, error } = await db.from('prayer_audio').select('id, audio_path').lt('created_at', before).order('created_at').limit(200);
    if (error || !old?.length) return;
    const paths = old.map((r) => r.audio_path as string | null).filter((p): p is string => !!p && !p.startsWith('shared/') && !p.startsWith('circles/'));
    if (paths.length) await db.storage.from(BUCKET).remove(paths);
    await db.from('prayer_audio').delete().in('id', old.map((r) => r.id));
    if (old.length < 200) return;
  }
}
if (!onAmplify) {
  setTimeout(() => cleanOldAudio().catch((err) => app.log.error({ err }, 'Cleaning old recordings failed')), 60_000);
  setInterval(() => cleanOldAudio().catch((err) => app.log.error({ err }, 'Cleaning old recordings failed')), 6 * 3600_000).unref();
}

// Timers don't run on Amplify between requests, so an outside scheduler calls this a few times a day.
// It exists only when MAINTENANCE_KEY is set, and is safe to repeat.
const MAINTENANCE_KEY = (process.env.MAINTENANCE_KEY ?? '').trim();
app.post('/internal/maintenance', { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req, reply) => {
  const given = Buffer.from(String(req.headers['x-maintenance-key'] ?? '').trim());
  const want = Buffer.from(MAINTENANCE_KEY);
  if (!want.length || given.length !== want.length || !timingSafeEqual(given, want)) return reply.code(404).send({ error: 'Not found' });
  await seedOfficial(db);
  await cleanOldAudio();
  return { ok: true };
});

// ---- Accounts ---------------------------------------------------------------

// Delete the signed-in person's account and everything saved with it (Apple requires this in-app).
app.delete('/api/account', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
  const auth = req.headers.authorization ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return reply.code(401).send({ error: 'Not signed in' });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return reply.code(401).send({ error: 'Not signed in' });
  await db.from('user_data').delete().eq('user_id', data.user.id);
  // Circles this person started are deleted with the account; remove their saved prayers too.
  const { data: owned } = await db.from('circles').select('id').eq('owner_id', data.user.id);
  await removeCircleAudio(db, (owned ?? []).map((c) => c.id as string)).catch(() => {});
  const { error: delErr } = await db.auth.admin.deleteUser(data.user.id);
  if (delErr) throw delErr;
  return { ok: true };
});

// ---- Push notifications ------------------------------------------------------

app.post<{ Body: { token?: string } }>(
  '/api/push-token',
  { config: { rateLimit: { max: 30, timeWindow: '1 hour', keyGenerator: (req) => deviceOf(req) ?? req.ip } } },
  async (req, reply) => {
    const device = deviceOf(req);
    if (!device) return reply.code(400).send({ error: 'Missing device id' });
    const token = req.body?.token;
    if (!isExpoToken(token)) return reply.code(400).send({ error: 'Bad token' });
    const { error } = await db.from('push_tokens').upsert({ device_id: device, token, updated_at: new Date().toISOString() });
    if (error) throw error;
    return { ok: true };
  },
);

/** Tell the person who asked that someone prayed (never blocks the "I prayed" page). */
async function notifyPrayed(invite: { token: string; device_id: string; title: string | null; last_notified_at: string | null }, name: string) {
  const { count } = await db.from('prayed_marks').select('id', { count: 'exact', head: true }).eq('token', invite.token);
  const msg = prayedMessage({ count: count ?? 1, name, title: invite.title }, invite.last_notified_at ? new Date(invite.last_notified_at) : null);
  if (!msg) return;
  const { data: rows } = await db.from('push_tokens').select('token').eq('device_id', invite.device_id);
  const tokens = (rows ?? []).map((r) => r.token as string);
  await db.from('prayer_invites').update({ last_notified_at: new Date().toISOString() }).eq('token', invite.token);
  const dead = await sendPush(tokens, msg, { open: '/journal' });
  if (dead.length) await db.from('push_tokens').delete().in('token', dead);
}

// ---- Prayer invites (API for the app) -------------------------------------

app.post<{ Body: { title: string | null; details: string | null; fromName: string; visibility: 'family' | 'public' } }>(
  '/api/invites',
  { config: { rateLimit: { max: 30, timeWindow: '1 hour', keyGenerator: (req) => deviceOf(req) ?? req.ip } } },
  async (req, reply) => {
    const device = deviceOf(req);
    if (!device) return reply.code(400).send({ error: 'Missing device id' });
    const b = req.body ?? ({} as never);
    if (!['family', 'public'].includes(b.visibility)) return reply.code(400).send({ error: 'Bad visibility' });
    const token = newToken();
    const { error } = await db.from('prayer_invites').insert({
      token,
      device_id: device,
      from_name: String(b.fromName ?? '').slice(0, 40),
      title: b.title ? String(b.title).slice(0, 80) : null,
      details: b.details ? String(b.details).slice(0, 400) : null,
      visibility: b.visibility,
    });
    if (error) throw error;
    return { token };
  },
);

app.post<{ Body: { tokens: string[] } }>('/api/invites/status', async (req, reply) => {
  const device = deviceOf(req);
  if (!device) return reply.code(400).send({ error: 'Missing device id' });
  const tokens = (req.body?.tokens ?? []).filter((t) => typeof t === 'string').slice(0, 100);
  if (!tokens.length) return {};
  // Only the creator's own invites.
  const { data: owned } = await db.from('prayer_invites').select('token').eq('device_id', device).in('token', tokens);
  const mine = (owned ?? []).map((o) => o.token as string);
  const { data: marks } = await db.from('prayed_marks').select('token, display_name').in('token', mine.length ? mine : ['-']).order('prayed_at', { ascending: false });
  const out: Record<string, { count: number; names: string[] }> = {};
  for (const t of mine) out[t] = { count: 0, names: [] };
  for (const m of marks ?? []) {
    const o = out[m.token as string];
    o.count += 1;
    const n = String(m.display_name ?? '').trim();
    if (n && !o.names.includes(n) && o.names.length < 20) o.names.push(n);
  }
  return out;
});

async function ownerUpdate(req: FastifyRequest<{ Params: { token: string } }>, patch: Record<string, unknown>) {
  const device = deviceOf(req);
  if (!device) return false;
  const { data, error } = await db.from('prayer_invites').update(patch).eq('token', req.params.token).eq('device_id', device).select('token');
  return !error && (data?.length ?? 0) > 0;
}

app.post<{ Params: { token: string }; Body: { note?: string } }>('/api/invites/:token/answered', async (req, reply) => {
  const ok = await ownerUpdate(req, { status: 'answered', answered_note: req.body?.note ? String(req.body.note).slice(0, 200) : null, answered_at: new Date().toISOString() });
  return ok ? { ok: true } : reply.code(404).send({ error: 'Not found' });
});

app.post<{ Params: { token: string } }>('/api/invites/:token/close', async (req, reply) => {
  const ok = await ownerUpdate(req, { status: 'closed' });
  return ok ? { ok: true } : reply.code(404).send({ error: 'Not found' });
});

// ---- Prayer invite web page (what family opens) ---------------------------

async function loadInvite(token: string) {
  if (!/^[A-Za-z0-9_-]{8,32}$/.test(token)) return null;
  const { data } = await db.from('prayer_invites').select('*').eq('token', token).maybeSingle();
  if (!data) return null;
  const { count } = await db.from('prayed_marks').select('id', { count: 'exact', head: true }).eq('token', token);
  return { invite: data, count: count ?? 0 };
}

app.get<{ Params: { token: string }; Querystring: { prayed?: string } }>('/p/:token', async (req, reply) => {
  const found = await loadInvite(req.params.token);
  reply.type('text/html; charset=utf-8').header('cache-control', 'no-store');
  if (!found) return reply.code(404).send(renderNotFound());
  const { invite, count } = found;
  return renderInvitePage({
    token: invite.token,
    fromName: invite.from_name,
    title: invite.title,
    details: invite.details,
    status: invite.status,
    answeredNote: invite.answered_note,
    count,
    justPrayed: req.query.prayed === '1',
    appStoreUrl: APP_STORE_URL,
    android: /android/i.test(req.headers['user-agent'] ?? ''),
  });
});

app.post<{ Params: { token: string }; Body: { name?: string } }>(
  '/p/:token/prayed',
  { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } },
  async (req, reply) => {
    const found = await loadInvite(req.params.token);
    if (!found || found.invite.status !== 'open') return reply.redirect(`/p/${encodeURIComponent(req.params.token)}`, 303);
    const ipHash = createHash('sha256').update(`${req.ip}:${req.params.token}`).digest('hex').slice(0, 32);
    // One mark per person per request (by hashed IP), so a refresh doesn't double count.
    const { count } = await db.from('prayed_marks').select('id', { count: 'exact', head: true }).eq('token', req.params.token).eq('ip_hash', ipHash);
    if (!count) {
      const name = String(req.body?.name ?? '').replace(/[<>]/g, '').trim().slice(0, 40);
      await db.from('prayed_marks').insert({ token: req.params.token, display_name: name, ip_hash: ipHash });
      await afterReply(notifyPrayed(found.invite, name).catch((err) => req.log.error({ err }, 'Prayer notification failed')));
    }
    return reply.redirect(`/p/${encodeURIComponent(req.params.token)}?prayed=1`, 303);
  },
);

app.setErrorHandler((err, req, reply) => {
  req.log.error({ err }, 'Request failed');
  const code = (err as { statusCode?: number }).statusCode;
  reply.code(code && code < 500 ? code : 500).send({ error: code === 429 ? 'Too many requests, try again later' : 'Something went wrong' });
});

await app.listen(listenAddress());
