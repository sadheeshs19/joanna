// Prayer circles: ready-made circles anyone can join, and private circles people create and
// share by link, with a pinned verse, updates from the host, and comments.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { adventNight, guessNight } from './advent.js';
import { bookList, chapter, lookup, search, suggest } from './bible.js';
import { escapeHtml, PLAY_URL } from './invite-page.js';
import { ANNOUNCEMENTS, sendPush } from './notify.js';
import { moderate } from './moderation.js';
import { writeCirclePrayer } from './prayer.js';
import { crisisResponse } from './safety.js';
import { premiumProvider, sample, speak, voiceChoice, type Provider, type Style } from './tts.js';
import { layout } from './site.js';

// Voices on the admin page's comparison list: provider, voice choice, label, Google voice name, reading style.
// Edge is the voice in use; the Google samples still play (the key is kept) for comparing or switching back.
const VOICE_SAMPLES: [Provider, string, string, string?, Style?][] = [
  ['edge', 'joanna', 'IN USE: Joanna (Edge, Ava), bedtime', undefined, 'bedtime'],
  ['edge', 'joanna', 'IN USE: Joanna (Edge, Ava), sleep prayer, slowest', undefined, 'sleep'],
  ['edge', 'samuel', 'IN USE: Samuel (Edge, Andrew), bedtime', undefined, 'bedtime'],
  ['edge', 'grace', 'IN USE: Grace (Edge, Sonia, British), bedtime', undefined, 'bedtime'],
  ['google', 'joanna', 'Google, not in use: Joanna (Sulafat), one pace, no pauses', undefined, 'flat'],
  ['google', 'joanna', 'Google, not in use: Joanna (Sulafat), bedtime pace with pauses', undefined, 'bedtime'],
  ['google', 'joanna', 'Google, not in use: Joanna (Sulafat), sleep prayer, slowest', undefined, 'sleep'],
  ['google', 'joanna', 'Google, not in use: Option for Joanna: Achernar (soft), bedtime', 'Achernar', 'bedtime'],
  ['google', 'grace', 'Google, not in use: Grace (Vindemiatrix, British), bedtime', undefined, 'bedtime'],
  ['google', 'samuel', 'Google, not in use: Samuel (Algieba), bedtime', undefined, 'bedtime'],
  ['google', 'samuel', 'Google, not in use: Male option: Enceladus (soft, breathy), bedtime', 'Enceladus', 'bedtime'],
  ['google', 'samuel', 'Google, not in use: Male option: Charon, bedtime', 'Charon', 'bedtime'],
  ['google', 'samuel', 'Google, not in use: Male option: Iapetus (clear), bedtime', 'Iapetus', 'bedtime'],
  ['google', 'samuel', 'Google, not in use: Male option: Umbriel (easy-going), bedtime', 'Umbriel', 'bedtime'],
  ['google', 'samuel', 'Google, not in use: Male option: Achird (friendly), bedtime', 'Achird', 'bedtime'],
  ['google', 'samuel', 'Google, not in use: Male option: Schedar (even), bedtime', 'Schedar', 'bedtime'],
];

type Official = { slug: string; title: string; description: string; icon: string; verse: string; sort: number; from?: string; to?: string };

/** The ready-made circles. Kept in code and copied into the database when the server starts. */
export const OFFICIAL: Official[] = [
  { slug: '24-nights', title: '24 Nights to Christmas', description: 'A bedtime prayer each night through the Christmas story, from 1 to 24 December.', icon: 'star', verse: 'Isaiah 9:6', sort: 0, from: '11-26', to: '12-24' },
  { slug: 'sick', title: 'For the sick', description: 'Praying for healing, comfort and strength for all who are unwell, and for those who care for them.', icon: 'heart', verse: 'Jeremiah 30:17', sort: 10 },
  { slug: 'exams', title: 'Exams and studies', description: 'For students, exams, interviews and results: wisdom, calm and a clear mind.', icon: 'book', verse: 'James 1:5', sort: 20 },
  { slug: 'family', title: 'Marriage and family', description: 'For husbands and wives, parents and children, and homes full of patience and love.', icon: 'house', verse: '1 Corinthians 13:4-7', sort: 30 },
  { slug: 'work', title: 'Work and money', description: 'For jobs, businesses, debts and daily bread.', icon: 'briefcase', verse: 'Philippians 4:19', sort: 40 },
  { slug: 'peace', title: 'Anxiety and peace', description: 'For worried minds and heavy hearts: God\'s peace that passes understanding.', icon: 'leaf', verse: 'Philippians 4:6-7', sort: 50 },
  { slug: 'grief', title: 'Grief and loss', description: 'For everyone who is mourning someone they love.', icon: 'cloud', verse: 'Matthew 5:4', sort: 60 },
  { slug: 'children', title: 'Babies and children', description: 'For couples hoping for a child, mothers expecting, and little ones growing up.', icon: 'sparkles', verse: 'Psalm 127:3', sort: 70 },
  { slug: 'travel', title: 'Travel and safety', description: 'For journeys, people far from home, and safe returns.', icon: 'airplane', verse: 'Psalm 121:8', sort: 80 },
  { slug: 'world', title: 'Peace in the world', description: 'For nations at war, for refugees, and for peace on earth.', icon: 'globe', verse: 'Matthew 5:9', sort: 90 },
];

const MAX_OWNED = 10;
const MAX_MEMBERS = 500;
const AUTO_HIDE_REPORTS = 3;

type Deps = { db: SupabaseClient; deviceOf: (req: FastifyRequest) => string | null };
type User = { id: string };

function inSeason(c: { active_from?: string | null; active_to?: string | null }, day: string) {
  if (!c.active_from || !c.active_to) return true;
  const md = day.slice(5);
  return md >= c.active_from && md <= c.active_to;
}

function dayOf(v: unknown) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : guessNight();
}

function cleanText(s: unknown, max: number) {
  return typeof s === 'string' ? s.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max) : '';
}

export async function seedOfficial(db: SupabaseClient) {
  const rows = OFFICIAL.map((o) => {
    const v = lookup(o.verse);
    return {
      kind: 'official',
      slug: o.slug,
      title: o.title,
      description: o.description,
      icon: o.icon,
      verse_ref: v?.ref ?? null,
      verse_text: v?.text ?? null,
      sort: o.sort,
      active_from: o.from ?? null,
      active_to: o.to ?? null,
    };
  });
  const { error } = await db.from('circles').upsert(rows, { onConflict: 'slug' });
  if (error) throw error;
}

// Invite codes people can read out and type: 6 characters, capitals and numbers, without
// look-alikes (no O/0, I/1/L).
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newInviteCode() {
  const bytes = randomBytes(6);
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}
/** The ways a typed code might be stored: as typed (older codes are mixed case) and in capitals. */
export function codeVariants(code: unknown) {
  const typed = String(code ?? '').trim().replace(/\s+/g, '').slice(0, 40);
  return [...new Set([typed, typed.toUpperCase()])].filter(Boolean);
}

/** Remove the saved circle prayers (audio files) of circles that are being deleted. */
export async function removeCircleAudio(db: SupabaseClient, circleIds: string[]) {
  for (const id of circleIds) {
    const { data: files } = await db.storage.from('prayers').list(`circles/${id}`, { limit: 1000 });
    if (files?.length) await db.storage.from('prayers').remove(files.map((f) => `circles/${id}/${f.name}`));
  }
}

export function registerCircles(app: FastifyInstance, { db, deviceOf }: Deps) {
  // ---- Who is asking -------------------------------------------------------------
  const tokenCache = new Map<string, { id: string; until: number }>();
  async function userOf(req: FastifyRequest): Promise<User | null> {
    const auth = req.headers.authorization ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!token) return null;
    const hit = tokenCache.get(token);
    if (hit && hit.until > Date.now()) return { id: hit.id };
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return null;
    tokenCache.set(token, { id: data.user.id, until: Date.now() + 5 * 60_000 });
    if (tokenCache.size > 5000) tokenCache.clear();
    return { id: data.user.id };
  }
  async function needUser(req: FastifyRequest, reply: FastifyReply) {
    const user = await userOf(req);
    if (!user) {
      reply.code(401).send({ error: 'Please sign in to use circles you create or comment in.' });
      return null;
    }
    const { data: ban } = await db.from('banned_users').select('user_id').eq('user_id', user.id).maybeSingle();
    if (ban) {
      reply.code(403).send({ error: 'Your account can no longer post in circles.' });
      return null;
    }
    return user;
  }
  const country = (req: FastifyRequest) => (typeof req.headers['cf-ipcountry'] === 'string' ? req.headers['cf-ipcountry'] : undefined);

  type Counts = { tonight: number; week: number; members: number; now: number; prayedTonight: boolean };
  // Someone is "praying now" while their phone is playing the circle's prayer (it checks in every 30 s).
  const LIVE_SECONDS = 75;

  async function counts(ids: string[], day: string, device?: string | null) {
    if (!ids.length) return new Map<string, Counts>();
    const liveSince = new Date(Date.now() - LIVE_SECONDS * 1000).toISOString();
    const [{ data: c }, { data: m }, { data: live }, { data: mine }] = await Promise.all([
      db.rpc('circle_counts', { p_day: day, p_ids: ids }),
      db.rpc('circle_member_counts', { p_ids: ids }),
      db.from('circle_presence').select('circle_id').in('circle_id', ids).gte('seen_at', liveSince),
      device ? db.from('circle_prayers').select('circle_id').in('circle_id', ids).eq('device_id', device).eq('day', day) : Promise.resolve({ data: [] }),
    ]);
    const out = new Map<string, Counts>();
    for (const id of ids) out.set(id, { tonight: 0, week: 0, members: 0, now: 0, prayedTonight: false });
    for (const r of (c ?? []) as { circle_id: string; tonight: number; week: number }[]) Object.assign(out.get(r.circle_id)!, { tonight: Number(r.tonight), week: Number(r.week) });
    for (const r of (m ?? []) as { circle_id: string; members: number }[]) out.get(r.circle_id)!.members = Number(r.members);
    for (const r of (live ?? []) as { circle_id: string }[]) out.get(r.circle_id)!.now += 1;
    for (const r of (mine ?? []) as { circle_id: string }[]) out.get(r.circle_id)!.prayedTonight = true;
    return out;
  }

  const summary = (c: Record<string, unknown>, n?: Counts) => ({
    id: c.id,
    kind: c.kind,
    slug: c.slug ?? null,
    title: c.title,
    description: c.description,
    icon: c.icon,
    ownerName: c.owner_name ?? null,
    verse: c.verse_ref ? { ref: c.verse_ref, text: c.verse_text } : null,
    tonight: n?.tonight ?? 0,
    week: n?.week ?? 0,
    members: n?.members ?? 0,
    // People playing the circle's prayer right now (including you); the app shows the red dot from 1.
    now: n?.now ?? 0,
    prayedTonight: n?.prayedTonight ?? false,
  });

  const COLS = 'id, kind, slug, title, description, icon, owner_id, owner_name, invite_code, verse_ref, verse_text, update_text, update_at, sort, active_from, active_to, hidden';

  // ---- Circles list ------------------------------------------------------------------
  app.get<{ Querystring: { day?: string } }>('/api/circles', async (req) => {
    const day = dayOf(req.query.day);
    const user = await userOf(req);
    const { data: official } = await db.from('circles').select(COLS).eq('kind', 'official').eq('hidden', false).order('sort');
    let mine: Record<string, unknown>[] = [];
    if (user) {
      const { data: rows } = await db.from('circle_members').select('circle_id').eq('user_id', user.id);
      const ids = (rows ?? []).map((r) => r.circle_id as string);
      if (ids.length) {
        const { data } = await db.from('circles').select(COLS).in('id', ids).eq('hidden', false).order('created_at', { ascending: false });
        mine = data ?? [];
      }
    }
    const visible = (official ?? []).filter((c) => inSeason(c, day));
    const n = await counts([...visible, ...mine].map((c) => c.id as string), day, deviceOf(req));
    return {
      official: visible.map((c) => ({ ...summary(c, n.get(c.id as string)), featured: Boolean(c.active_from) })),
      mine: mine.map((c) => ({ ...summary(c, n.get(c.id as string)), isOwner: c.owner_id === user?.id })),
    };
  });

  // ---- Who uses Joanna (optional age range) ----------------------------------------------
  // Only counted in total, by phone, never shown to anyone else.
  const AGE_RANGES = ['under-18', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'] as const;
  app.post<{ Body: { ageRange?: string | null } }>(
    '/api/about-me',
    { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const device = deviceOf(req);
      if (!device) return reply.code(400).send({ error: 'Missing device id' });
      const age = req.body?.ageRange;
      if (age === null || age === undefined || age === '') {
        await db.from('device_profiles').delete().eq('device_id', device);
        return { ok: true };
      }
      if (!(AGE_RANGES as readonly string[]).includes(age)) return reply.code(400).send({ error: 'Unknown age range' });
      await db.from('device_profiles').upsert({ device_id: device, age_range: age, updated_at: new Date().toISOString() });
      return { ok: true };
    },
  );

  // ---- Praying now ---------------------------------------------------------------------
  // While a phone plays a circle's prayer it checks in every 30 seconds; it stops counting
  // a little after it stops checking in. Old check-ins are cleared out as new ones arrive.
  app.post<{ Params: { id: string }; Body: { playing?: boolean } }>(
    '/api/circles/:id/presence',
    { config: { rateLimit: { max: 240, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const device = deviceOf(req);
      if (!device || !/^[0-9a-f-]{36}$/i.test(req.params.id)) return reply.code(400).send({ error: 'Bad request' });
      if (req.body?.playing === false) {
        await db.from('circle_presence').delete().eq('circle_id', req.params.id).eq('device_id', device);
      } else {
        await db.from('circle_presence').upsert({ circle_id: req.params.id, device_id: device, seen_at: new Date().toISOString() }, { onConflict: 'circle_id,device_id' });
        if (Math.random() < 0.05) await db.from('circle_presence').delete().lt('seen_at', new Date(Date.now() - 3600_000).toISOString());
      }
      const { count } = await db
        .from('circle_presence')
        .select('device_id', { count: 'exact', head: true })
        .eq('circle_id', req.params.id)
        .gte('seen_at', new Date(Date.now() - LIVE_SECONDS * 1000).toISOString());
      return { now: count ?? 0 };
    },
  );

  // ---- Tonight's circle prayer --------------------------------------------------------
  // One spoken prayer per circle per night, made the first time someone plays it and shared by
  // everyone in the circle. A new one is made if the host changes the verse or posts an update,
  // at most a few times a night.
  const CIRCLE_PRAYERS_PER_NIGHT = 4;
  const circlePrayerJobs = new Map<string, Promise<{ audioUrl: string; script: string }>>();

  app.get<{ Params: { id: string }; Querystring: { day?: string } }>(
    '/api/circles/:id/prayer',
    { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const day = dayOf(req.query.day);
      if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return reply.code(404).send({ error: 'Circle not found' });
      const { data: c } = await db.from('circles').select(COLS).eq('id', req.params.id).maybeSingle();
      if (!c || c.hidden) return reply.code(404).send({ error: 'Circle not found' });
      if (c.kind === 'private') {
        const user = await userOf(req);
        const { data: m } = user
          ? await db.from('circle_members').select('user_id').eq('circle_id', c.id).eq('user_id', user.id).maybeSingle()
          : { data: null };
        if (!m) return reply.code(403).send({ error: 'This circle is private. Ask for an invite link.' });
      }

      const advent = c.slug === '24-nights' ? adventNight(day) : null;
      // The newest open requests (up to 5) are prayed for by first name, or as "someone" if anonymous.
      const { data: reqRows } = await db
        .from('circle_requests')
        .select('id, author_name, anonymous, body')
        .eq('circle_id', c.id)
        .eq('hidden', false)
        .eq('answered', false)
        .gte('created_at', new Date(Date.now() - 7 * 86400_000).toISOString())
        .order('created_at', { ascending: false })
        .limit(5);
      const requests = (reqRows ?? []).map((r) => ({ name: r.anonymous ? null : ((r.author_name as string).split(' ')[0] ?? null), body: r.body as string }));
      const version = createHash('sha256')
        .update(JSON.stringify([c.title, c.description, c.verse_ref, c.update_text, advent?.night ?? null, (reqRows ?? []).map((r) => r.id)]))
        .digest('hex')
        .slice(0, 16);

      // Already made tonight for this version of the circle: everyone hears the same one.
      const { data: made } = await db
        .from('circle_prayer_audio')
        .select('version, audio_path, script')
        .eq('circle_id', c.id)
        .eq('day', day)
        .order('created_at', { ascending: false });
      const hit = (made ?? []).find((m) => m.version === version) ?? ((made ?? []).length >= CIRCLE_PRAYERS_PER_NIGHT ? made![0] : null);
      if (hit) return { audioUrl: db.storage.from('prayers').getPublicUrl(hit.audio_path as string).data.publicUrl, script: hit.script as string };

      const key = `${c.id}:${day}:${version}`;
      let job = circlePrayerJobs.get(key);
      if (!job) {
        job = (async () => {
          const script = await writeCirclePrayer(
            {
              title: c.title as string,
              description: c.description as string,
              verse: c.verse_ref && c.verse_text ? { ref: c.verse_ref as string, text: c.verse_text as string } : null,
              update: (c.update_text as string | null) ?? null,
              kind: c.kind as 'official' | 'private',
              requests,
            },
            advent,
          );
          const spoken = await speak(script, false);
          const path = `circles/${c.id}/${day}-${version}.mp3`;
          const { error } = await db.storage.from('prayers').upload(path, spoken.audio, { contentType: 'audio/mpeg', upsert: true });
          if (error) throw error;
          await db.from('circle_prayer_audio').upsert({ circle_id: c.id, day, version, audio_path: path, script });
          return { audioUrl: db.storage.from('prayers').getPublicUrl(path).data.publicUrl, script };
        })();
        circlePrayerJobs.set(key, job);
        job.finally(() => circlePrayerJobs.delete(key)).catch(() => {});
      }
      try {
        return await job;
      } catch (err) {
        req.log.error({ err }, 'Circle prayer failed');
        return reply.code(503).send({ error: 'Tonight\'s circle prayer could not be made just now. Please try again in a minute.' });
      }
    },
  );

  // ---- One circle --------------------------------------------------------------------
  app.get<{ Params: { id: string }; Querystring: { day?: string } }>('/api/circles/:id', async (req, reply) => {
    const day = dayOf(req.query.day);
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return reply.code(404).send({ error: 'Circle not found' });
    const { data: c } = await db.from('circles').select(COLS).eq('id', req.params.id).maybeSingle();
    if (!c || c.hidden) return reply.code(404).send({ error: 'Circle not found' });
    const user = await userOf(req);
    let isMember = false;
    if (c.kind === 'private') {
      if (user) {
        const { data: m } = await db.from('circle_members').select('user_id').eq('circle_id', c.id).eq('user_id', user.id).maybeSingle();
        isMember = Boolean(m);
      }
      if (!isMember) return reply.code(403).send({ error: 'This circle is private. Ask for an invite link.' });
    }
    const n = (await counts([c.id], day)).get(c.id);
    const device = deviceOf(req);
    let prayedTonight = false;
    if (device) {
      const { data: p } = await db.from('circle_prayers').select('day').eq('circle_id', c.id).eq('device_id', device).eq('day', day).maybeSingle();
      prayedTonight = Boolean(p);
    }

    let comments: unknown[] = [];
    if (c.kind === 'private') {
      const [{ data: rows }, { data: blocks }] = await Promise.all([
        db.from('circle_comments').select('id, user_id, author_name, body, created_at').eq('circle_id', c.id).eq('hidden', false).order('created_at', { ascending: false }).limit(100),
        user ? db.from('user_blocks').select('blocked_id').eq('user_id', user.id) : Promise.resolve({ data: [] as { blocked_id: string }[] }),
      ]);
      const blocked = new Set((blocks ?? []).map((b) => b.blocked_id as string));
      const list = (rows ?? []).filter((r) => !blocked.has(r.user_id as string));
      const ids = list.map((r) => r.id as string);
      const amens = new Map<string, { n: number; mine: boolean }>();
      if (ids.length) {
        const { data: a } = await db.from('comment_amens').select('comment_id, user_id').in('comment_id', ids);
        for (const r of a ?? []) {
          const e = amens.get(r.comment_id as string) ?? { n: 0, mine: false };
          e.n += 1;
          if (r.user_id === user?.id) e.mine = true;
          amens.set(r.comment_id as string, e);
        }
      }
      comments = list.map((r) => ({
        id: r.id,
        authorId: r.user_id,
        authorName: r.author_name,
        body: r.body,
        createdAt: r.created_at,
        amens: amens.get(r.id as string)?.n ?? 0,
        amenByMe: amens.get(r.id as string)?.mine ?? false,
        mine: r.user_id === user?.id,
      }));
    }

    return {
      ...summary(c, n),
      isOwner: Boolean(user && c.owner_id === user.id),
      isMember,
      prayedTonight,
      inviteCode: c.kind === 'private' ? c.invite_code : null,
      update: c.update_text ? { text: c.update_text, at: c.update_at } : null,
      comments,
    };
  });

  // ---- Invite links ------------------------------------------------------------------
  app.get<{ Params: { code: string } }>('/api/circles/invite/:code', async (req, reply) => {
    const { data: c } = await db.from('circles').select(COLS).in('invite_code', codeVariants(req.params.code)).eq('kind', 'private').maybeSingle();
    if (!c || c.hidden) return reply.code(404).send({ error: 'This invite link is no longer valid.' });
    const n = (await counts([c.id], guessNight())).get(c.id);
    return summary(c, n);
  });

  app.post<{ Body: { code?: string; name?: string } }>(
    '/api/circles/join',
    { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const user = await needUser(req, reply);
      if (!user) return;
      const { data: c } = await db.from('circles').select('id, hidden').in('invite_code', codeVariants(req.body?.code)).eq('kind', 'private').maybeSingle();
      if (!c || c.hidden) return reply.code(404).send({ error: 'This invite link is no longer valid.' });
      const { count } = await db.from('circle_members').select('user_id', { count: 'exact', head: true }).eq('circle_id', c.id);
      if ((count ?? 0) >= MAX_MEMBERS) return reply.code(409).send({ error: 'This circle is full.' });
      const { error } = await db.from('circle_members').upsert({ circle_id: c.id, user_id: user.id, name: cleanText(req.body?.name, 40) || 'Friend' }, { onConflict: 'circle_id,user_id', ignoreDuplicates: true });
      if (error) throw error;
      return { id: c.id };
    },
  );

  // ---- Create, change, leave, delete -------------------------------------------------
  app.post<{ Body: { title?: string; description?: string; name?: string } }>(
    '/api/circles',
    { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const user = await needUser(req, reply);
      if (!user) return;
      const title = cleanText(req.body?.title, 60);
      const description = cleanText(req.body?.description, 300);
      const name = cleanText(req.body?.name, 40) || 'Friend';
      if (title.length < 3) return reply.code(400).send({ error: 'Give your circle a name.' });
      const { count } = await db.from('circles').select('id', { count: 'exact', head: true }).eq('owner_id', user.id);
      if ((count ?? 0) >= MAX_OWNED) return reply.code(409).send({ error: `You can have up to ${MAX_OWNED} circles. Delete one to start another.` });
      const verdict = await moderate(`${title}\n${description}`);
      if (verdict === 'crisis') return reply.code(422).send({ error: 'It sounds like things are very hard right now.', safety: crisisResponse(country(req)) });
      if (verdict === 'block') return reply.code(422).send({ error: 'Please keep the name and description kind and prayerful, without links.' });
      const firstVerse = suggest(`${title} ${description}`, 1)[0];
      const { data: c, error } = await db
        .from('circles')
        .insert({
          kind: 'private',
          title,
          description,
          icon: 'heart',
          owner_id: user.id,
          owner_name: name,
          invite_code: newInviteCode(),
          verse_ref: firstVerse?.ref ?? null,
          verse_text: firstVerse?.text ?? null,
        })
        .select('id, invite_code')
        .single();
      if (error) throw error;
      await db.from('circle_members').insert({ circle_id: c.id, user_id: user.id, name });
      return { id: c.id, inviteCode: c.invite_code };
    },
  );

  async function ownCircle(req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const user = await needUser(req, reply);
    if (!user) return null;
    const { data: c } = await db.from('circles').select('id, owner_id, kind').eq('id', req.params.id).maybeSingle();
    if (!c || c.kind !== 'private' || c.owner_id !== user.id) {
      reply.code(403).send({ error: 'Only the person who made this circle can change it.' });
      return null;
    }
    return { user, circle: c };
  }

  app.patch<{ Params: { id: string }; Body: { verseRef?: string; update?: string | null; title?: string; description?: string } }>(
    '/api/circles/:id',
    { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const own = await ownCircle(req, reply);
      if (!own) return;
      const b = req.body ?? {};
      const patch: Record<string, unknown> = {};
      if (b.verseRef !== undefined) {
        const v = lookup(b.verseRef);
        if (!v) return reply.code(400).send({ error: 'That verse could not be found.' });
        patch.verse_ref = v.ref;
        patch.verse_text = v.text;
      }
      const texts: string[] = [];
      if (b.title !== undefined) {
        patch.title = cleanText(b.title, 60);
        if ((patch.title as string).length < 3) return reply.code(400).send({ error: 'Give your circle a name.' });
        texts.push(patch.title as string);
      }
      if (b.description !== undefined) texts.push((patch.description = cleanText(b.description, 300)) as string);
      if (b.update !== undefined) {
        const u = b.update === null ? '' : cleanText(b.update, 400);
        patch.update_text = u || null;
        patch.update_at = u ? new Date().toISOString() : null;
        if (u) texts.push(u);
      }
      if (texts.length) {
        const verdict = await moderate(texts.join('\n'));
        if (verdict === 'crisis') return reply.code(422).send({ error: 'It sounds like things are very hard right now.', safety: crisisResponse(country(req)) });
        if (verdict === 'block') return reply.code(422).send({ error: 'Please keep it kind and prayerful, without links.' });
      }
      if (!Object.keys(patch).length) return { ok: true };
      const { error } = await db.from('circles').update(patch).eq('id', own.circle.id);
      if (error) throw error;
      return { ok: true };
    },
  );

  app.delete<{ Params: { id: string } }>('/api/circles/:id', async (req, reply) => {
    const own = await ownCircle(req, reply);
    if (!own) return;
    await removeCircleAudio(db, [own.circle.id]).catch(() => {});
    await db.from('circles').delete().eq('id', own.circle.id);
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>('/api/circles/:id/leave', async (req, reply) => {
    const user = await needUser(req, reply);
    if (!user) return;
    const { data: c } = await db.from('circles').select('owner_id').eq('id', req.params.id).maybeSingle();
    if (c?.owner_id === user.id) return reply.code(409).send({ error: 'You made this circle. Delete it instead of leaving.' });
    await db.from('circle_members').delete().eq('circle_id', req.params.id).eq('user_id', user.id);
    return { ok: true };
  });

  // ---- Praying -------------------------------------------------------------------------
  app.post<{ Body: { ids?: string[]; day?: string } }>(
    '/api/circles/prayed',
    { config: { rateLimit: { max: 60, timeWindow: '1 hour', keyGenerator: (req) => deviceOf(req) ?? req.ip } } },
    async (req, reply) => {
      const device = deviceOf(req);
      if (!device) return reply.code(400).send({ error: 'Missing device id' });
      const day = dayOf(req.body?.day);
      const ids = (req.body?.ids ?? []).filter((id) => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 20);
      if (!ids.length) return { ok: true };
      const { data: real } = await db.from('circles').select('id').in('id', ids);
      const rows = (real ?? []).map((c) => ({ circle_id: c.id, device_id: device, day }));
      if (rows.length) await db.from('circle_prayers').upsert(rows, { onConflict: 'circle_id,device_id,day', ignoreDuplicates: true });
      return { ok: true };
    },
  );

  // ---- Comments ------------------------------------------------------------------------
  app.post<{ Params: { id: string }; Body: { body?: string; name?: string } }>(
    '/api/circles/:id/comments',
    { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const user = await needUser(req, reply);
      if (!user) return;
      const body = cleanText(req.body?.body, 500);
      if (!body) return reply.code(400).send({ error: 'Write something first.' });
      const { data: m } = await db.from('circle_members').select('user_id').eq('circle_id', req.params.id).eq('user_id', user.id).maybeSingle();
      if (!m) return reply.code(403).send({ error: 'Join the circle to comment.' });
      const verdict = await moderate(body);
      if (verdict === 'crisis') return reply.code(422).send({ error: 'It sounds like things are very hard right now. Your message was not posted.', safety: crisisResponse(country(req)) });
      if (verdict === 'block') return reply.code(422).send({ error: 'Please keep comments kind and prayerful, without links or personal details.' });
      const { data, error } = await db
        .from('circle_comments')
        .insert({ circle_id: req.params.id, user_id: user.id, author_name: cleanText(req.body?.name, 40) || 'Friend', body })
        .select('id, created_at')
        .single();
      if (error) throw error;
      return { id: data.id, createdAt: data.created_at };
    },
  );

  app.delete<{ Params: { id: string } }>('/api/comments/:id', async (req, reply) => {
    const user = await needUser(req, reply);
    if (!user) return;
    const { data: cm } = await db.from('circle_comments').select('id, user_id, circle_id').eq('id', req.params.id).maybeSingle();
    if (!cm) return { ok: true };
    const { data: c } = await db.from('circles').select('owner_id').eq('id', cm.circle_id).maybeSingle();
    if (cm.user_id !== user.id && c?.owner_id !== user.id) return reply.code(403).send({ error: 'You can only delete your own comments.' });
    await db.from('circle_comments').delete().eq('id', cm.id);
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>('/api/comments/:id/amen', async (req, reply) => {
    const user = await needUser(req, reply);
    if (!user) return;
    const { data: had } = await db.from('comment_amens').select('user_id').eq('comment_id', req.params.id).eq('user_id', user.id).maybeSingle();
    if (had) await db.from('comment_amens').delete().eq('comment_id', req.params.id).eq('user_id', user.id);
    else await db.from('comment_amens').insert({ comment_id: req.params.id, user_id: user.id });
    return { amen: !had };
  });

  // ---- Prayer requests ------------------------------------------------------------------
  // Someone asks the circle to pray for something; others tap "I prayed". The person who asked
  // hears about it at a few milestones, so it is encouraging without being noisy.
  const REQUEST_DAYS = 30; // open requests stay up this long
  const ANSWERED_DAYS = 14; // answered ones stay up this long after being answered
  const OPEN_REQUESTS_PER_PERSON = 3;
  const MILESTONES = new Set([1, 3, 5, 10, 25, 50, 100, 250, 500, 1000]);

  async function canSeeCircle(req: FastifyRequest, circleId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(circleId)) return null;
    const { data: c } = await db.from('circles').select('id, kind, owner_id, hidden').eq('id', circleId).maybeSingle();
    if (!c || c.hidden) return null;
    const user = await userOf(req);
    if (c.kind === 'private') {
      if (!user) return null;
      const { data: m } = await db.from('circle_members').select('user_id').eq('circle_id', c.id).eq('user_id', user.id).maybeSingle();
      if (!m) return null;
    }
    return { circle: c, user };
  }

  /** Open (and recently answered) requests in a circle, newest first. */
  async function listRequests(circleId: string, viewer: { userId?: string; device?: string | null }) {
    const since = new Date(Date.now() - REQUEST_DAYS * 86400_000).toISOString();
    const { data: rows } = await db
      .from('circle_requests')
      .select('id, user_id, author_name, anonymous, body, answered, answer_note, answered_at, created_at')
      .eq('circle_id', circleId)
      .eq('hidden', false)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(60);
    let list = (rows ?? []).filter(
      (r) => !r.answered || !r.answered_at || Date.now() - new Date(r.answered_at as string).getTime() < ANSWERED_DAYS * 86400_000,
    );
    if (viewer.userId) {
      const { data: blocks } = await db.from('user_blocks').select('blocked_id').eq('user_id', viewer.userId);
      const blocked = new Set((blocks ?? []).map((b) => b.blocked_id as string));
      list = list.filter((r) => !blocked.has(r.user_id as string));
    }
    const ids = list.map((r) => r.id as string);
    const [{ data: counts }, { data: mine }] = await Promise.all([
      ids.length ? db.rpc('request_prayer_counts', { p_ids: ids }) : Promise.resolve({ data: [] }),
      ids.length && viewer.device
        ? db.from('request_prayers').select('request_id').eq('device_id', viewer.device).in('request_id', ids)
        : Promise.resolve({ data: [] }),
    ]);
    const prayed = new Map(((counts ?? []) as { request_id: string; prayed: number }[]).map((x) => [x.request_id, Number(x.prayed)]));
    const prayedByMe = new Set(((mine ?? []) as { request_id: string }[]).map((x) => x.request_id));
    return list.map((r) => ({
      id: r.id as string,
      authorId: r.user_id as string,
      authorName: r.anonymous ? 'Someone' : (r.author_name as string),
      anonymous: Boolean(r.anonymous),
      body: r.body as string,
      answered: Boolean(r.answered),
      answerNote: (r.answer_note as string | null) ?? null,
      createdAt: r.created_at as string,
      prayed: prayed.get(r.id as string) ?? 0,
      prayedByMe: prayedByMe.has(r.id as string),
      mine: viewer.userId === r.user_id,
    }));
  }

  app.get<{ Params: { id: string } }>('/api/circles/:id/requests', async (req, reply) => {
    const seen = await canSeeCircle(req, req.params.id);
    if (!seen) return reply.code(404).send({ error: 'Circle not found' });
    return listRequests(seen.circle.id as string, { userId: seen.user?.id, device: deviceOf(req) });
  });

  app.post<{ Params: { id: string }; Body: { body?: string; name?: string; anonymous?: boolean } }>(
    '/api/circles/:id/requests',
    { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const user = await needUser(req, reply);
      if (!user) return;
      const seen = await canSeeCircle(req, req.params.id);
      if (!seen) return reply.code(403).send({ error: 'Join the circle to ask for prayer.' });
      const body = cleanText(req.body?.body, 500);
      if (body.length < 5) return reply.code(400).send({ error: 'Tell the circle what to pray for.' });
      const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
      const { count } = await db
        .from('circle_requests')
        .select('id', { count: 'exact', head: true })
        .eq('circle_id', req.params.id)
        .eq('user_id', user.id)
        .eq('answered', false)
        .gte('created_at', weekAgo);
      if ((count ?? 0) >= OPEN_REQUESTS_PER_PERSON)
        return reply.code(429).send({ error: `You can have ${OPEN_REQUESTS_PER_PERSON} open requests in a circle each week. Mark one as answered or delete one to add another.` });
      const verdict = await moderate(body);
      if (verdict === 'crisis') return reply.code(422).send({ error: 'It sounds like things are very hard right now. Your request was not posted.', safety: crisisResponse(country(req)) });
      if (verdict === 'block') return reply.code(422).send({ error: 'Please keep requests kind and prayerful, without links, phone numbers or other personal details.' });
      const { data, error } = await db
        .from('circle_requests')
        .insert({
          circle_id: req.params.id,
          user_id: user.id,
          device_id: deviceOf(req),
          author_name: cleanText(req.body?.name, 40) || 'Friend',
          anonymous: req.body?.anonymous === true,
          body,
        })
        .select('id')
        .single();
      if (error) throw error;
      return { id: data.id };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/api/requests/:id/pray',
    { config: { rateLimit: { max: 120, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const device = deviceOf(req);
      if (!device) return reply.code(400).send({ error: 'Missing device id' });
      if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return reply.code(404).send({ error: 'Request not found' });
      const { data: r } = await db.from('circle_requests').select('id, circle_id, device_id, hidden').eq('id', req.params.id).maybeSingle();
      if (!r || r.hidden) return reply.code(404).send({ error: 'Request not found' });
      if (!(await canSeeCircle(req, r.circle_id as string))) return reply.code(403).send({ error: 'Join the circle to pray with it.' });
      const { error } = await db.from('request_prayers').insert({ request_id: r.id, device_id: device });
      const fresh = !error; // already prayed: the insert hits the primary key
      // Praying for someone counts as praying with the circle tonight.
      await db.from('circle_prayers').upsert({ circle_id: r.circle_id, device_id: device, day: dayOf(guessNight()) }, { onConflict: 'circle_id,device_id,day', ignoreDuplicates: true });
      const { count } = await db.from('request_prayers').select('device_id', { count: 'exact', head: true }).eq('request_id', r.id);
      const n = count ?? 0;
      if (fresh && MILESTONES.has(n) && r.device_id && r.device_id !== device) {
        // Tell the person who asked, at a few milestones.
        const { data: toks } = await db.from('push_tokens').select('token').eq('device_id', r.device_id);
        const tokens = (toks ?? []).map((t) => t.token as string);
        if (tokens.length) {
          const msg =
            n === 1
              ? { title: 'Someone prayed for you 🙏', body: 'Someone in your prayer circle just prayed for your request.' }
              : { title: `${n} people have prayed for you 🙏`, body: 'Your prayer circle is holding your request before God.' };
          sendPush(tokens, msg, { open: `/circle/${r.circle_id}` })
            .then((dead) => (dead.length ? db.from('push_tokens').delete().in('token', dead) : null))
            .catch((err) => req.log.error({ err }, 'Could not send the prayed notification'));
        }
      }
      return { prayed: n, prayedByMe: true };
    },
  );

  app.post<{ Params: { id: string }; Body: { note?: string } }>('/api/requests/:id/answered', async (req, reply) => {
    const user = await needUser(req, reply);
    if (!user) return;
    const { data: r } = await db.from('circle_requests').select('id, user_id').eq('id', req.params.id).maybeSingle();
    if (!r || r.user_id !== user.id) return reply.code(403).send({ error: 'Only the person who asked can mark it answered.' });
    const note = cleanText(req.body?.note, 300);
    if (note) {
      const verdict = await moderate(note);
      if (verdict !== 'ok') return reply.code(422).send({ error: 'Please keep it kind, without links or personal details.' });
    }
    await db.from('circle_requests').update({ answered: true, answer_note: note || null, answered_at: new Date().toISOString() }).eq('id', r.id);
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>('/api/requests/:id', async (req, reply) => {
    const user = await needUser(req, reply);
    if (!user) return;
    const { data: r } = await db.from('circle_requests').select('id, user_id, circle_id').eq('id', req.params.id).maybeSingle();
    if (!r) return { ok: true };
    const { data: c } = await db.from('circles').select('owner_id').eq('id', r.circle_id).maybeSingle();
    if (r.user_id !== user.id && c?.owner_id !== user.id) return reply.code(403).send({ error: 'You can only delete your own requests.' });
    await db.from('circle_requests').delete().eq('id', r.id);
    return { ok: true };
  });

  // ---- Reports and blocks --------------------------------------------------------------
  app.post<{ Body: { circleId?: string; commentId?: string; requestId?: string; reason?: string } }>(
    '/api/report',
    { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const user = await userOf(req);
      const device = deviceOf(req);
      const circleId = typeof req.body?.circleId === 'string' ? req.body.circleId : null;
      const commentId = typeof req.body?.commentId === 'string' ? req.body.commentId : null;
      const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId : null;
      if (!circleId && !commentId && !requestId) return reply.code(400).send({ error: 'Nothing to report' });
      await db.from('circle_reports').insert({ circle_id: circleId, comment_id: commentId, request_id: requestId, reporter_id: user?.id ?? null, reporter_device: device, reason: cleanText(req.body?.reason, 200) });
      if (requestId) {
        const { data: reps } = await db.from('circle_reports').select('reporter_id, reporter_device').eq('request_id', requestId).eq('resolved', false);
        const people = new Set((reps ?? []).map((r) => r.reporter_id ?? r.reporter_device));
        if (people.size >= AUTO_HIDE_REPORTS) await db.from('circle_requests').update({ hidden: true }).eq('id', requestId);
      }
      if (commentId) {
        // Hide a comment straight away once several different people report it.
        const { data: reps } = await db.from('circle_reports').select('reporter_id, reporter_device').eq('comment_id', commentId).eq('resolved', false);
        const people = new Set((reps ?? []).map((r) => r.reporter_id ?? r.reporter_device));
        if (people.size >= AUTO_HIDE_REPORTS) await db.from('circle_comments').update({ hidden: true }).eq('id', commentId);
      }
      return { ok: true };
    },
  );

  app.post<{ Body: { userId?: string; block?: boolean } }>('/api/block', async (req, reply) => {
    const user = await needUser(req, reply);
    if (!user) return;
    const other = req.body?.userId;
    if (typeof other !== 'string' || other === user.id) return reply.code(400).send({ error: 'Bad request' });
    if (req.body?.block === false) await db.from('user_blocks').delete().eq('user_id', user.id).eq('blocked_id', other);
    else await db.from('user_blocks').upsert({ user_id: user.id, blocked_id: other }, { onConflict: 'user_id,blocked_id', ignoreDuplicates: true });
    return { ok: true };
  });

  // ---- Bible -----------------------------------------------------------------------------
  app.get('/api/bible/books', async (_req, reply) => {
    reply.header('cache-control', 'public, max-age=86400');
    return bookList();
  });
  app.get<{ Querystring: { book?: string; c?: string } }>('/api/bible/chapter', async (req, reply) => {
    const verses = chapter(req.query.book ?? '', Number(req.query.c));
    if (!verses) return reply.code(404).send({ error: 'Chapter not found' });
    reply.header('cache-control', 'public, max-age=86400');
    return verses;
  });
  app.get<{ Querystring: { q?: string } }>('/api/bible/search', async (req) => search(cleanText(req.query.q, 80)));
  app.get<{ Querystring: { about?: string } }>('/api/bible/suggest', async (req) => suggest(cleanText(req.query.about, 300)));

  // ---- Invite page (opens the app, or the store) --------------------------------------------
  app.get<{ Params: { code: string } }>('/c/:code', async (req, reply) => {
    const { data: c } = await db.from('circles').select('id, title, description, owner_name, verse_ref, verse_text, hidden, invite_code').in('invite_code', codeVariants(req.params.code)).eq('kind', 'private').maybeSingle();
    reply.type('text/html; charset=utf-8');
    if (!c || c.hidden) {
      return reply.code(404).send(layout('Joanna', 'Prayer circle', `<div class="doc"><h1>This invite link is no longer valid</h1><p class="muted">Ask the person who shared it for a new link.</p></div>`));
    }
    const android = /android/i.test(req.headers['user-agent'] ?? '');
    const store = android ? PLAY_URL : (process.env.APP_STORE_URL ?? '/');
    const code = encodeURIComponent(req.params.code);
    const t = escapeHtml(c.title as string);
    return reply.send(
      layout(
        `${t} · Joanna`,
        `Join the prayer circle "${t}" on Joanna.`,
        `<section class="hero">
  <p class="soon">${escapeHtml((c.owner_name as string) || 'Someone')} invited you to pray together</p>
  <h1>${t}</h1>
  ${c.description ? `<p>${escapeHtml(c.description as string)}</p>` : ''}
  ${c.verse_text ? `<p class="quote">“${escapeHtml(c.verse_text as string)}”<br><span class="soon">${escapeHtml(c.verse_ref as string)}</span></p>` : ''}
  <a class="cta" href="joanna://join/${code}">Open in Joanna</a>
  <p class="soon">Don't have Joanna yet? <a style="color:var(--moon)" href="${escapeHtml(store)}">Get it free</a>, then open this link again, or enter this code on the Circles tab in Joanna:</p>
  <p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:4px 0">${escapeHtml(String(c.invite_code ?? code))}</p>
</section>`,
      ),
    );
  });

  // ---- Admin: review reports ---------------------------------------------------------------
  // Trimmed: a space or line break pasted into Render with the key would otherwise never match.
  const ADMIN_KEY = (process.env.ADMIN_KEY ?? '').trim();
  const isAdmin = (key: unknown) => {
    if (!ADMIN_KEY || typeof key !== 'string') return false;
    const given = Buffer.from(key.trim());
    const want = Buffer.from(ADMIN_KEY);
    return given.length === want.length && timingSafeEqual(given, want);
  };

  // Voice samples for the admin page: made once per server start, then kept in memory.
  const SAMPLE_TEXT =
    'Lord, as this day comes to an end, we rest in you. Thank you for the people we love, and for every quiet mercy we did not notice. Watch over them tonight, wherever they are.\n\nQuiet our hearts, and give us your peace, the peace that passes all understanding. Amen.';
  const sampleCache = new Map<string, Promise<Buffer>>();
  app.get<{ Querystring: { key?: string; provider?: string; choice?: string; name?: string; style?: string } }>('/admin/voice-sample', async (req, reply) => {
    if (!isAdmin(req.query.key)) return reply.code(404).send('Not found');
    const provider = (['google', 'elevenlabs', 'Google, not in use: edge'].includes(req.query.provider ?? '') ? req.query.provider : 'edge') as Provider;
    const choice = voiceChoice(req.query.choice);
    const name = typeof req.query.name === 'string' ? req.query.name : undefined;
    const style = (['flat', 'bedtime', 'sleep', 'kids', 'day'].includes(req.query.style ?? '') ? req.query.style : 'flat') as Style;
    const k = `${provider}:${choice}:${name ?? ''}:${style}`;
    let job = sampleCache.get(k);
    if (!job) {
      job = sample(provider, SAMPLE_TEXT, choice, name, style);
      sampleCache.set(k, job);
      job.catch(() => sampleCache.delete(k));
    }
    try {
      const audio = await job;
      return reply.type('audio/mpeg').header('cache-control', 'no-store').send(audio);
    } catch (err) {
      return reply.code(503).type('text/plain').send(String((err as Error).message ?? err));
    }
  });

  app.get<{ Querystring: { key?: string; store?: string } }>('/admin/reports', async (req, reply) => {
    reply.type('text/html; charset=utf-8').header('cache-control', 'no-store').header('x-robots-tag', 'noindex');
    if (!isAdmin(req.query.key)) return reply.code(404).send('Not found');
    const { data: reps } = await db.from('circle_reports').select('id, circle_id, comment_id, request_id, reason, created_at').eq('resolved', false).order('created_at', { ascending: false }).limit(100);
    const commentIds = [...new Set((reps ?? []).map((r) => r.comment_id).filter(Boolean))] as string[];
    const circleIds = [...new Set((reps ?? []).map((r) => r.circle_id).filter(Boolean))] as string[];
    const requestIds = [...new Set((reps ?? []).map((r) => r.request_id).filter(Boolean))] as string[];
    const { data: rqs } = requestIds.length
      ? await db.from('circle_requests').select('id, user_id, author_name, anonymous, body, hidden').in('id', requestIds)
      : { data: [] as Record<string, unknown>[] };
    const rqBy = new Map((rqs ?? []).map((q) => [q.id as string, q]));
    const [{ data: cms }, { data: cs }] = await Promise.all([
      commentIds.length ? db.from('circle_comments').select('id, user_id, author_name, body, hidden').in('id', commentIds) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      circleIds.length ? db.from('circles').select('id, title, description, owner_id, hidden').in('id', circleIds) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ]);
    const cmBy = new Map((cms ?? []).map((c) => [c.id as string, c]));
    const cBy = new Map((cs ?? []).map((c) => [c.id as string, c]));
    const key = escapeHtml(req.query.key as string);
    const form = (action: string, fields: Record<string, string>, label: string) =>
      `<form method="post" action="/admin/act" style="display:inline"><input type="hidden" name="key" value="${key}"><input type="hidden" name="action" value="${action}">${Object.entries(fields)
        .map(([k, v]) => `<input type="hidden" name="${k}" value="${escapeHtml(v)}">`)
        .join('')}<button>${label}</button></form>`;
    const rows = (reps ?? [])
      .map((r) => {
        const cm = r.comment_id ? cmBy.get(r.comment_id as string) : null;
        const rq = r.request_id ? rqBy.get(r.request_id as string) : null;
        const c = r.circle_id ? cBy.get(r.circle_id as string) : null;
        if (r.request_id) {
          const what = rq
            ? `<b>Prayer request by ${escapeHtml(rq.author_name as string)}${rq.anonymous ? ' (posted anonymously)' : ''}</b>${rq.hidden ? ' (hidden)' : ''}: ${escapeHtml(rq.body as string)}`
            : 'Already deleted';
          const actions = [
            rq ? form(rq.hidden ? 'unhide-request' : 'hide-request', { id: rq.id as string }, rq.hidden ? 'Show request' : 'Hide request') : '',
            rq ? form('ban', { id: rq.user_id as string }, 'Ban author') : '',
            form('resolve', { id: r.id as string }, 'Done'),
          ].join(' ');
          return `<div class="card" style="margin-bottom:12px"><p class="muted">${new Date(r.created_at as string).toUTCString()}${r.reason ? ` · ${escapeHtml(r.reason as string)}` : ''}</p><p>${what}</p><p>${actions}</p></div>`;
        }
        const what = cm
          ? `<b>Comment by ${escapeHtml(cm.author_name as string)}</b>${cm.hidden ? ' (hidden)' : ''}: ${escapeHtml(cm.body as string)}`
          : c
            ? `<b>Circle</b>${c.hidden ? ' (hidden)' : ''}: ${escapeHtml(c.title as string)} — ${escapeHtml((c.description as string) ?? '')}`
            : 'Already deleted';
        const actions = [
          cm ? form(cm.hidden ? 'unhide-comment' : 'hide-comment', { id: cm.id as string }, cm.hidden ? 'Show comment' : 'Hide comment') : '',
          c && !cm ? form(c.hidden ? 'unhide-circle' : 'hide-circle', { id: c.id as string }, c.hidden ? 'Show circle' : 'Hide circle') : '',
          cm ? form('ban', { id: cm.user_id as string }, 'Ban author') : c ? form('ban', { id: c.owner_id as string }, 'Ban owner') : '',
          form('resolve', { id: r.id as string }, 'Done'),
        ].join(' ');
        return `<div class="card" style="margin-bottom:12px"><p class="muted">${new Date(r.created_at as string).toUTCString()}${r.reason ? ` · ${escapeHtml(r.reason as string)}` : ''}</p><p>${what}</p><p>${actions}</p></div>`;
      })
      .join('');
    // Christmas announcements: each can be sent once, to everyone who allows notifications.
    const [{ count: devices }, { data: sent }] = await Promise.all([
      db.from('push_tokens').select('token', { count: 'exact', head: true }),
      db.from('broadcasts').select('id, sent_at, recipients'),
    ]);
    const sentBy = new Map((sent ?? []).map((b) => [b.id as string, b]));
    // Age ranges people chose (optional), as totals only.
    const { data: ages } = await db.from('device_profiles').select('age_range');
    const ageCounts = new Map<string, number>();
    for (const a of ages ?? []) ageCounts.set(a.age_range as string, (ageCounts.get(a.age_range as string) ?? 0) + 1);
    const ageTotal = ages?.length ?? 0;
    const ageRows = AGE_RANGES.map((r) => {
      const n = ageCounts.get(r) ?? 0;
      const pct = ageTotal ? Math.round((n / ageTotal) * 100) : 0;
      return `<tr><td>${r === 'under-18' ? 'Under 18' : r}</td><td style="text-align:right">${n}</td><td style="width:60%"><div style="height:10px;border-radius:5px;background:#2E3550;width:${pct}%"></div></td><td style="text-align:right">${pct}%</td></tr>`;
    }).join('');
    // Accounts made per day, in India time, split by the store they came from (counts only).
    // The database function saves 'ios' or 'android' per account the first time it can tell,
    // from the app's sign-in. Anonymous sessions aren't counted.
    type Split = { ios: number; android: number; unknown: number };
    const perDay = new Map<string, Split>();
    const bump = (day: string, platform: string, n: number) => {
      const row = perDay.get(day) ?? { ios: 0, android: 0, unknown: 0 };
      const k = platform === 'ios' || platform === 'android' ? platform : 'unknown';
      row[k] += n;
      perDay.set(day, row);
    };
    const { data: byPlatform, error: platformErr } = await db.rpc('admin_signups_by_platform');
    if (!platformErr && Array.isArray(byPlatform)) {
      for (const r of byPlatform as { day: string; platform: string; accounts: number }[]) bump(String(r.day).slice(0, 10), r.platform, Number(r.accounts) || 0);
    } else {
      if (platformErr) req.log.warn({ err: platformErr }, 'Could not count sign-ups by store');
      for (let page = 1; page <= 50; page++) {
        const { data: list, error: listErr } = await db.auth.admin.listUsers({ page, perPage: 1000 });
        if (listErr || !list) break;
        for (const u of list.users) {
          if (u.is_anonymous) continue;
          bump(new Date(Date.parse(u.created_at) + 330 * 60_000).toISOString().slice(0, 10), 'unknown', 1);
        }
        if (list.users.length < 1000) break;
      }
    }
    // Filter: all stores, App Store only or Google Play only (?store=ios|android).
    const storeQ = req.query.store;
    const store: 'all' | 'ios' | 'android' = storeQ === 'ios' || storeQ === 'android' ? storeQ : 'all';
    const countOf = (r: Split) => (store === 'all' ? r.ios + r.android + r.unknown : r[store]);
    const totals = [...perDay.values()].reduce((t, r) => ({ ios: t.ios + r.ios, android: t.android + r.android, unknown: t.unknown + r.unknown }), { ios: 0, android: 0, unknown: 0 });
    const accounts = totals.ios + totals.android + totals.unknown;
    const shown = store === 'all' ? accounts : totals[store];
    const busiest = Math.max(1, ...[...perDay.values()].map(countOf));
    const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const storeCell = (r: Split) =>
      [r.ios ? `App Store ${r.ios}` : '', r.android ? `Google Play ${r.android}` : '', r.unknown ? `unknown ${r.unknown}` : ''].filter(Boolean).join(' · ');
    const signupRows = [...perDay.entries()]
      .filter(([, r]) => countOf(r) > 0)
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([d, r]) => {
        const n = countOf(r);
        return `<tr><td>${dayLabel(d)}</td><td style="text-align:right">${n}</td><td style="width:40%"><div style="height:10px;border-radius:5px;background:#2E3550;width:${Math.round((n / busiest) * 100)}%"></div></td><td class="muted" style="text-align:right;white-space:nowrap">${store === 'all' ? storeCell(r) : store === 'ios' ? 'App Store' : 'Google Play'}</td></tr>`;
      })
      .join('');
    const filterLink = (value: 'all' | 'ios' | 'android', label: string) =>
      value === store
        ? `<b>${label}</b>`
        : `<a style="color:inherit" href="/admin/reports?key=${encodeURIComponent(String(req.query.key))}${value === 'all' ? '' : `&store=${value}`}">${label}</a>`;
    const filters = `<p>Show: ${filterLink('all', 'All')} · ${filterLink('ios', `App Store (${totals.ios})`)} · ${filterLink('android', `Google Play (${totals.android})`)}</p>`;
    const signupTable = `<h2>Sign-ups by date</h2><p class="muted">${accounts} accounts in all: ${totals.ios} from the App Store, ${totals.android} from Google Play${totals.unknown ? `, ${totals.unknown} unknown` : ''}. Newest day first (India time). ${devices ?? 0} phones allow notifications.</p>${filters}<table style="width:100%;border-collapse:collapse">${signupRows || `<tr><td class="muted">${shown ? '' : store === 'all' ? 'No accounts yet.' : 'None from this store yet.'}</td></tr>`}</table>`;
    // Phones per country (counts only), from the two-letter code saved with each device.
    const countryCounts = new Map<string, number>();
    for (let from = 0; from < 100_000; from += 1000) {
      const { data: cRows, error: cErr } = await db.from('device_countries').select('country').range(from, from + 999);
      if (cErr || !cRows) break;
      for (const r of cRows) countryCounts.set(r.country as string, (countryCounts.get(r.country as string) ?? 0) + 1);
      if (cRows.length < 1000) break;
    }
    const countryTotal = [...countryCounts.values()].reduce((a, b) => a + b, 0);
    const regionName = new Intl.DisplayNames(['en'], { type: 'region' });
    const nameOf = (code: string) => {
      try {
        return regionName.of(code) ?? code;
      } catch {
        return code;
      }
    };
    const countryRows = [...countryCounts.entries()]
      .sort((a, b) => b[1] - a[1] || nameOf(a[0]).localeCompare(nameOf(b[0])))
      .map(([c, n]) => {
        const pct = countryTotal ? Math.round((n / countryTotal) * 100) : 0;
        return `<tr><td>${escapeHtml(nameOf(c))}</td><td style="text-align:right">${n}</td><td style="width:60%"><div style="height:10px;border-radius:5px;background:#2E3550;width:${pct}%"></div></td><td style="text-align:right">${pct}%</td></tr>`;
      })
      .join('');
    const hereNow = typeof req.headers['cf-ipcountry'] === 'string' ? nameOf(req.headers['cf-ipcountry']) : 'unknown';
    const countryTable = `<h2>Countries</h2><p class="muted">${countryTotal} phones, counted from 1 December 2026 as each phone uses the app. Only the country is saved, never the IP address. This page sees you in: ${escapeHtml(hereNow)}.</p><table style="width:100%;border-collapse:collapse">${countryRows || '<tr><td class="muted">No countries saved yet.</td></tr>'}</table>`;
    const ageTable = `<h2>Who uses Joanna</h2><p class="muted">${ageTotal} people chose an age range (it's optional).</p><table style="width:100%;border-collapse:collapse">${ageRows}</table>`;
    const announce = ANNOUNCEMENTS.map((a) => {
      const done = sentBy.get(a.id);
      const button = done
        ? `<p class="muted">Sent ${new Date(done.sent_at as string).toUTCString()} to ${done.recipients} phones.</p>`
        : `<form method="post" action="/admin/act" onsubmit="return confirm('Send this to ${devices ?? 0} phones now? It can only be sent once.')"><input type="hidden" name="key" value="${key}"><input type="hidden" name="action" value="broadcast"><input type="hidden" name="id" value="${a.id}"><button>Send to ${devices ?? 0} phones</button></form>`;
      return `<div class="card" style="margin-bottom:12px"><p class="muted">${escapeHtml(a.when)}</p><p><b>${escapeHtml(a.title)}</b><br>${escapeHtml(a.body)}</p>${button}</div>`;
    }).join('');
    return reply.send(
      layout(
        'Reports · Joanna',
        'Reports',
        `<div class="doc"><h1>Reports to review</h1>${rows || '<p class="muted">Nothing to review.</p>'}${signupTable}${countryTable}${ageTable}<h2>Voices</h2><p class="muted">The same short prayer in each voice, to compare. The premium voice in use now: ${premiumProvider ?? 'none (everyone hears the free voice)'}.</p>${VOICE_SAMPLES.map(([p, c, label, n, st]) => `<p><b>${label}</b><br><audio controls preload="none" src="/admin/voice-sample?key=${encodeURIComponent(String(req.query.key))}&provider=${p}&choice=${c}${n ? `&name=${n}` : ''}${st ? `&style=${st}` : ''}"></audio></p>`).join('')}<h2>Christmas announcements</h2><p class="muted">Sent to every phone that allows Joanna's notifications, including the older app version.</p>${announce}</div>`,
      ),
    );
  });

  app.post<{ Body: { key?: string; action?: string; id?: string } }>('/admin/act', async (req, reply) => {
    if (!isAdmin(req.body?.key)) return reply.code(404).send('Not found');
    const id = req.body?.id ?? '';
    switch (req.body?.action) {
      case 'hide-comment':
        await db.from('circle_comments').update({ hidden: true }).eq('id', id);
        await db.from('circle_reports').update({ resolved: true }).eq('comment_id', id);
        break;
      case 'unhide-comment':
        await db.from('circle_comments').update({ hidden: false }).eq('id', id);
        await db.from('circle_reports').update({ resolved: true }).eq('comment_id', id);
        break;
      case 'hide-circle':
        await db.from('circles').update({ hidden: true }).eq('id', id);
        await db.from('circle_reports').update({ resolved: true }).eq('circle_id', id);
        break;
      case 'unhide-circle':
        await db.from('circles').update({ hidden: false }).eq('id', id);
        await db.from('circle_reports').update({ resolved: true }).eq('circle_id', id);
        break;
      case 'ban':
        await db.from('banned_users').upsert({ user_id: id, reason: 'Reported content' }, { onConflict: 'user_id', ignoreDuplicates: true });
        await db.from('circle_comments').update({ hidden: true }).eq('user_id', id);
        await db.from('circle_requests').update({ hidden: true }).eq('user_id', id);
        await db.from('circles').update({ hidden: true }).eq('owner_id', id);
        break;
      case 'hide-request':
        await db.from('circle_requests').update({ hidden: true }).eq('id', id);
        break;
      case 'unhide-request':
        await db.from('circle_requests').update({ hidden: false }).eq('id', id);
        break;
      case 'resolve':
        await db.from('circle_reports').update({ resolved: true }).eq('id', id);
        break;
      case 'broadcast': {
        const a = ANNOUNCEMENTS.find((x) => x.id === id);
        if (!a) break;
        // Claim it first, so a double tap can't send it twice.
        const { error } = await db.from('broadcasts').insert({ id: a.id, recipients: 0 });
        if (error) break;
        const { data: rows } = await db.from('push_tokens').select('token');
        const tokens = [...new Set((rows ?? []).map((r) => r.token as string))];
        const dead = await sendPush(tokens, { title: a.title, body: a.body }, { open: a.open });
        if (dead.length) await db.from('push_tokens').delete().in('token', dead);
        await db.from('broadcasts').update({ recipients: tokens.length - dead.length, sent_at: new Date().toISOString() }).eq('id', a.id);
        break;
      }
    }
    return reply.redirect(`/admin/reports?key=${encodeURIComponent(req.body?.key ?? '')}`);
  });
}
