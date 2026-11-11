import formbody from '@fastify/formbody';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { createClient } from '@supabase/supabase-js';
import Fastify, { type FastifyRequest } from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderInvitePage, renderNotFound } from './invite-page.js';
import { writePrayer, type PrayerContext, type PrayerKind } from './prayer.js';
import { crisisResponse, looksLikeCrisis } from './safety.js';
import { isExpoToken, prayedMessage, sendPush } from './notify.js';
import { renderHome, renderPrivacy, renderSupport } from './site.js';
import { speak } from './tts.js';

// Accept the project URL with or without a trailing /rest/v1/ or slash.
const SUPABASE_URL = (process.env.SUPABASE_URL ?? '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const APP_STORE_URL = process.env.APP_STORE_URL ?? '/';
const BUCKET = 'prayers';

const db = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_SERVICE_ROLE_KEY || 'missing', { auth: { persistSession: false } });

const app = Fastify({ logger: true, trustProxy: true, bodyLimit: 64 * 1024 });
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

function newToken() {
  return randomBytes(9).toString('base64url'); // 12 url-safe characters, hard to guess
}

app.get('/health', async () => ({ ok: true }));

// ---- Website ----------------------------------------------------------------
const page = (html: () => string) => async (_req: FastifyRequest, reply: import('fastify').FastifyReply) =>
  reply.type('text/html; charset=utf-8').header('cache-control', 'public, max-age=300').send(html());
app.get('/', page(renderHome));
app.get('/privacy', page(renderPrivacy));
app.get('/support', page(renderSupport));

// ---- Prayers -------------------------------------------------------------

app.post<{ Body: { kind: PrayerKind; situation?: string; context: PrayerContext } }>(
  '/api/prayers',
  { config: { rateLimit: { max: 20, timeWindow: '1 hour', keyGenerator: (req) => deviceOf(req) ?? req.ip } } },
  async (req, reply) => {
    const device = deviceOf(req);
    if (!device) return reply.code(400).send({ error: 'Missing device id' });
    const { kind, situation, context } = req.body ?? ({} as never);
    if (!['night', 'morning', 'now'].includes(kind) || !context) return reply.code(400).send({ error: 'Bad request' });
    if (kind === 'now' && !situation?.trim()) return reply.code(400).send({ error: 'Tell us what is happening' });

    const country = typeof req.headers['cf-ipcountry'] === 'string' ? req.headers['cf-ipcountry'] : undefined;
    const preCrisis = kind === 'now' && looksLikeCrisis(situation);

    const { script, crisis } = await writePrayer(kind, context, situation);

    let audioUrl: string | null = null;
    try {
      const mp3 = await speak(script);
      const path = `${device}/${kind}-${Date.now()}.mp3`;
      const { error } = await db.storage.from(BUCKET).upload(path, mp3, { contentType: 'audio/mpeg', upsert: false });
      if (error) throw error;
      audioUrl = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      await db.from('prayer_audio').insert({ device_id: device, kind, audio_path: path });
    } catch (err) {
      req.log.error({ err }, 'Audio failed; returning text only');
    }

    return {
      kind,
      script,
      audioUrl,
      ...(preCrisis || crisis ? { safety: crisisResponse(country) } : {}),
    };
  },
);

// ---- Accounts ---------------------------------------------------------------

// Delete the signed-in person's account and everything saved with it (Apple requires this in-app).
app.delete('/api/account', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
  const auth = req.headers.authorization ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return reply.code(401).send({ error: 'Not signed in' });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return reply.code(401).send({ error: 'Not signed in' });
  await db.from('user_data').delete().eq('user_id', data.user.id);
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
  const body = prayedMessage({ count: count ?? 1, name, title: invite.title }, invite.last_notified_at ? new Date(invite.last_notified_at) : null);
  if (!body) return;
  const { data: rows } = await db.from('push_tokens').select('token').eq('device_id', invite.device_id);
  const tokens = (rows ?? []).map((r) => r.token as string);
  await db.from('prayer_invites').update({ last_notified_at: new Date().toISOString() }).eq('token', invite.token);
  const dead = await sendPush(tokens, body, { open: '/journal' });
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
      notifyPrayed(found.invite, name).catch((err) => req.log.error({ err }, 'Prayer notification failed'));
    }
    return reply.redirect(`/p/${encodeURIComponent(req.params.token)}?prayed=1`, 303);
  },
);

app.setErrorHandler((err, req, reply) => {
  req.log.error({ err }, 'Request failed');
  const code = (err as { statusCode?: number }).statusCode;
  reply.code(code && code < 500 ? code : 500).send({ error: code === 429 ? 'Too many requests, try again later' : 'Something went wrong' });
});

const port = Number(process.env.PORT ?? 3000);
await app.listen({ port, host: '0.0.0.0' });
