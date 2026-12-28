// Joanna Family: people on their own phones, wherever they live, praying for each other each night.
// Everyone in the family is named in everyone's bedtime prayer, family requests go into everyone's
// prayer, and when someone finishes praying the others hear "Mum prayed for you tonight".
import type { SupabaseClient } from '@supabase/supabase-js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { guessNight } from './advent.js';
import { codeVariants, newInviteCode } from './circles.js';
import { afterReply } from './host.js';
import { escapeHtml, PLAY_URL } from './invite-page.js';
import { sendPush, type PrayedMessage } from './notify.js';
import { layout } from './site.js';

type Deps = { db: SupabaseClient; deviceOf: (req: FastifyRequest) => string | null };

export const MAX_FAMILY = 30;

function clean(s: unknown, max: number) {
  return typeof s === 'string' ? s.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max) : '';
}
function dayOf(v: unknown) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : guessNight();
}

/** "Ravi is my Son" seen from Ravi's side: his parent. Plain words, so anyone can change them later. */
export function inverseRelation(relation: string): string | null {
  const r = relation.toLowerCase();
  if (/^(mother|mum|mom|father|dad|parent)$/.test(r)) return 'Child';
  if (/^(son|daughter|child)$/.test(r)) return 'Parent';
  if (/^(brother|sister|sibling)$/.test(r)) return 'Sibling';
  if (/^(spouse|husband|wife)$/.test(r)) return 'Spouse';
  if (/^(grandmother|grandfather|grandparent)$/.test(r)) return 'Grandchild';
  if (/^(grandson|granddaughter|grandchild)$/.test(r)) return 'Grandparent';
  if (/^(friend|cousin)$/.test(r)) return relation;
  return null;
}

/** Nights in a row (ending tonight, or last night if nobody has prayed yet tonight) that someone in the family prayed. */
export function familyStreak(days: string[], today: string) {
  const set = new Set(days);
  const back = (d: string) => {
    const t = new Date(`${d}T12:00:00Z`);
    t.setUTCDate(t.getUTCDate() - 1);
    return t.toISOString().slice(0, 10);
  };
  let d = set.has(today) ? today : back(today);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = back(d);
  }
  return n;
}

/** What the rest of the family hears when someone finishes their prayer. */
export function prayedForYou(name: string, requestTitle?: string | null): PrayedMessage {
  const who = name.trim() || 'Someone in your family';
  return {
    title: `🕯 ${who} prayed for you tonight`,
    body: requestTitle ? `And for ${requestTitle.replace(/[.!?]+$/, '')}.` : 'Tap to pray for them too.',
  };
}

export function registerFamily(app: FastifyInstance, { db, deviceOf }: Deps) {
  // ---- Who is asking (signed in) --------------------------------------------------------
  const tokenCache = new Map<string, { id: string; until: number }>();
  async function needUser(req: FastifyRequest, reply: FastifyReply) {
    const auth = req.headers.authorization ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const hit = token ? tokenCache.get(token) : undefined;
    if (hit && hit.until > Date.now()) return { id: hit.id };
    if (token) {
      const { data, error } = await db.auth.getUser(token);
      if (!error && data.user) {
        tokenCache.set(token, { id: data.user.id, until: Date.now() + 5 * 60_000 });
        if (tokenCache.size > 5000) tokenCache.clear();
        return { id: data.user.id };
      }
    }
    reply.code(401).send({ error: 'Please sign in to use Joanna Family.' });
    return null;
  }

  /** The family this person is in, and keep the phone they're using for notifications. */
  async function membership(userId: string, req: FastifyRequest) {
    const { data } = await db.from('family_members').select('family_id, name, device_id').eq('user_id', userId).maybeSingle();
    if (!data) return null;
    const device = deviceOf(req);
    if (device && device !== data.device_id) await db.from('family_members').update({ device_id: device }).eq('user_id', userId);
    return data as { family_id: string; name: string; device_id: string | null };
  }

  async function notifyFamily(familyId: string, exceptUserId: string, msg: PrayedMessage) {
    const { data: members } = await db.from('family_members').select('user_id, device_id').eq('family_id', familyId).neq('user_id', exceptUserId);
    const devices = (members ?? []).map((m) => m.device_id as string | null).filter((d): d is string => !!d);
    if (!devices.length) return;
    const { data: rows } = await db.from('push_tokens').select('token').in('device_id', devices);
    const tokens = (rows ?? []).map((r) => r.token as string);
    if (!tokens.length) return;
    const dead = await sendPush(tokens, msg, { open: '/family' });
    if (dead.length) await db.from('push_tokens').delete().in('token', dead);
  }
  const quietly = (p: Promise<unknown>) => afterReply(p.catch((err) => app.log.warn({ err }, 'Family notification failed')));

  async function familyView(familyId: string, userId: string, day: string) {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
    const [{ data: fam }, { data: members }, { data: rel }, { data: tonight }, { data: days }, { data: reqs }] = await Promise.all([
      db.from('families').select('id, name, owner_id, invite_code').eq('id', familyId).single(),
      db.from('family_members').select('user_id, name, joined_at').eq('family_id', familyId).order('joined_at'),
      db.from('family_relations').select('other_id, relation').eq('user_id', userId),
      db.from('family_prayers').select('user_id, at').eq('family_id', familyId).eq('day', day),
      db.from('family_prayers').select('day').eq('family_id', familyId).gte('day', new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10)),
      db.from('family_requests').select('id, user_id, author_name, title, details, until, status, answered_note, answered_at, created_at').eq('family_id', familyId).or(`status.eq.open,answered_at.gte.${since}`).order('created_at', { ascending: false }).limit(30),
    ]);
    const relOf = new Map((rel ?? []).map((r) => [r.other_id as string, r.relation as string]));
    const prayedAt = new Map((tonight ?? []).map((r) => [r.user_id as string, r.at as string]));
    const ids = (reqs ?? []).map((r) => r.id as string);
    const { data: rp } = ids.length ? await db.from('family_request_prayers').select('request_id, user_id').in('request_id', ids) : { data: [] };
    const nameOf = new Map((members ?? []).map((m) => [m.user_id as string, m.name as string]));
    const byReq = new Map<string, { nights: number; people: Set<string> }>();
    for (const r of (rp ?? []) as { request_id: string; user_id: string }[]) {
      const e = byReq.get(r.request_id) ?? { nights: 0, people: new Set<string>() };
      e.nights++;
      e.people.add(r.user_id);
      byReq.set(r.request_id, e);
    }
    return {
      id: fam!.id,
      name: fam!.name,
      inviteCode: fam!.invite_code,
      isOwner: fam!.owner_id === userId,
      streak: familyStreak([...new Set((days ?? []).map((d) => String(d.day)))], day),
      members: (members ?? []).map((m) => ({
        id: m.user_id,
        name: m.name,
        relation: relOf.get(m.user_id as string) ?? null,
        isMe: m.user_id === userId,
        prayedTonight: prayedAt.has(m.user_id as string),
        prayedAt: prayedAt.get(m.user_id as string) ?? null,
      })),
      requests: (reqs ?? []).map((r) => {
        const e = byReq.get(r.id as string);
        return {
          id: r.id,
          title: r.title,
          details: r.details,
          until: r.until,
          status: r.status,
          authorName: r.author_name,
          mine: r.user_id === userId,
          answeredNote: r.answered_note,
          answeredAt: r.answered_at,
          createdAt: r.created_at,
          nights: e?.nights ?? 0,
          prayedBy: [...(e?.people ?? [])].map((id) => nameOf.get(id) ?? '').filter(Boolean),
        };
      }),
    };
  }

  // ---- Your family -----------------------------------------------------------------------
  app.get<{ Querystring: { day?: string } }>('/api/family', async (req, reply) => {
    const user = await needUser(req, reply);
    if (!user) return;
    const m = await membership(user.id, req);
    if (!m) return { family: null };
    return { family: await familyView(m.family_id, user.id, dayOf(req.query.day)) };
  });

  app.post<{ Body: { name?: string; myName?: string; day?: string } }>(
    '/api/family',
    { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const user = await needUser(req, reply);
      if (!user) return;
      if (await membership(user.id, req)) return reply.code(409).send({ error: 'You are already in a family. Leave it first to start a new one.' });
      const myName = clean(req.body?.myName, 40) || 'Me';
      const name = clean(req.body?.name, 50) || `${myName}'s family`;
      let fam: { id: string } | null = null;
      for (let i = 0; i < 5 && !fam; i++) {
        const { data, error } = await db.from('families').insert({ name, owner_id: user.id, invite_code: newInviteCode() }).select('id').single();
        if (!error) fam = data;
        else if (error.code !== '23505') throw error;
      }
      if (!fam) throw new Error('Could not make an invite code');
      const { error } = await db.from('family_members').insert({ family_id: fam.id, user_id: user.id, name: myName, device_id: deviceOf(req) });
      if (error) throw error;
      return { family: await familyView(fam.id, user.id, dayOf(req.body?.day)) };
    },
  );

  // ---- Invite links -------------------------------------------------------------------------
  async function byCode(code: unknown) {
    const { data } = await db.from('families').select('id, name, owner_id, invite_code').in('invite_code', codeVariants(code)).maybeSingle();
    return data as { id: string; name: string; owner_id: string | null; invite_code: string } | null;
  }

  app.get<{ Params: { code: string } }>('/api/family/invite/:code', async (req, reply) => {
    const fam = await byCode(req.params.code);
    if (!fam) return reply.code(404).send({ error: 'This family invite is no longer valid.' });
    const { data: members } = await db.from('family_members').select('user_id, name').eq('family_id', fam.id).order('joined_at');
    const owner = (members ?? []).find((m) => m.user_id === fam.owner_id) ?? members?.[0];
    return { name: fam.name, ownerName: owner?.name ?? null, members: (members ?? []).map((m) => m.name) };
  });

  app.post<{ Body: { code?: string; myName?: string; relation?: string; day?: string } }>(
    '/api/family/join',
    { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const user = await needUser(req, reply);
      if (!user) return;
      const fam = await byCode(req.body?.code);
      if (!fam) return reply.code(404).send({ error: 'This family invite is no longer valid.' });
      const current = await membership(user.id, req);
      if (current && current.family_id !== fam.id) return reply.code(409).send({ error: 'You are already in another family. Leave it first in the Family tab.' });
      if (current) return { family: await familyView(fam.id, user.id, dayOf(req.body?.day)) };
      const { count } = await db.from('family_members').select('user_id', { count: 'exact', head: true }).eq('family_id', fam.id);
      if ((count ?? 0) >= MAX_FAMILY) return reply.code(409).send({ error: 'This family is full.' });
      const myName = clean(req.body?.myName, 40) || 'Family';
      const { error } = await db.from('family_members').insert({ family_id: fam.id, user_id: user.id, name: myName, device_id: deviceOf(req) });
      if (error) throw error;
      // "Mum is my Mother": saved both ways, so each of them is named the right way in the other's prayer
      const relation = clean(req.body?.relation, 30);
      const { data: owner } = await db.from('family_members').select('user_id').eq('family_id', fam.id).eq('user_id', fam.owner_id ?? '').maybeSingle();
      if (relation && owner) {
        const rows = [{ family_id: fam.id, user_id: user.id, other_id: owner.user_id, relation }];
        const back = inverseRelation(relation);
        if (back) rows.push({ family_id: fam.id, user_id: owner.user_id, other_id: user.id, relation: back });
        await db.from('family_relations').upsert(rows, { onConflict: 'user_id,other_id' });
      }
      await quietly(notifyFamily(fam.id, user.id, { title: `${myName} joined ${fam.name} 🏠`, body: `${myName} will be in your prayer from tonight.` }));
      return { family: await familyView(fam.id, user.id, dayOf(req.body?.day)) };
    },
  );

  // ---- What you call each person -----------------------------------------------------------
  app.post<{ Body: { memberId?: string; relation?: string } }>('/api/family/relation', async (req, reply) => {
    const user = await needUser(req, reply);
    if (!user) return;
    const m = await membership(user.id, req);
    if (!m) return reply.code(404).send({ error: 'You are not in a family.' });
    const other = String(req.body?.memberId ?? '');
    const { data: them } = await db.from('family_members').select('user_id').eq('family_id', m.family_id).eq('user_id', other).maybeSingle();
    if (!them || other === user.id) return reply.code(404).send({ error: 'That person is not in your family.' });
    const relation = clean(req.body?.relation, 30);
    if (!relation) await db.from('family_relations').delete().eq('user_id', user.id).eq('other_id', other);
    else await db.from('family_relations').upsert({ family_id: m.family_id, user_id: user.id, other_id: other, relation }, { onConflict: 'user_id,other_id' });
    return { ok: true };
  });

  app.post<{ Body: { name?: string } }>('/api/family/rename', async (req, reply) => {
    const user = await needUser(req, reply);
    if (!user) return;
    const m = await membership(user.id, req);
    if (!m) return reply.code(404).send({ error: 'You are not in a family.' });
    const name = clean(req.body?.name, 50);
    if (name.length < 2) return reply.code(400).send({ error: 'Give your family a name.' });
    await db.from('families').update({ name }).eq('id', m.family_id);
    return { ok: true };
  });

  // ---- Tonight's prayer ---------------------------------------------------------------------
  app.post<{ Body: { day?: string } }>(
    '/api/family/prayed',
    { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const user = await needUser(req, reply);
      if (!user) return;
      const m = await membership(user.id, req);
      if (!m) return { ok: true };
      const day = dayOf(req.body?.day);
      const { data: already } = await db.from('family_prayers').select('day').eq('family_id', m.family_id).eq('user_id', user.id).eq('day', day).maybeSingle();
      if (already) return { ok: true };
      await db.from('family_prayers').insert({ family_id: m.family_id, user_id: user.id, day });
      // every open family request was in that prayer
      const { data: open } = await db.from('family_requests').select('id, title, user_id').eq('family_id', m.family_id).eq('status', 'open').order('created_at', { ascending: false });
      if (open?.length) {
        await db.from('family_request_prayers').upsert(
          open.map((r) => ({ request_id: r.id, user_id: user.id, day })),
          { onConflict: 'request_id,user_id,day', ignoreDuplicates: true },
        );
      }
      // the newest request someone else asked for, to name in the notification
      const named = (open ?? []).find((r) => r.user_id !== user.id)?.title as string | undefined;
      await quietly(notifyFamily(m.family_id, user.id, prayedForYou(m.name, named)));
      return { ok: true };
    },
  );

  // ---- Family requests --------------------------------------------------------------------
  app.post<{ Body: { title?: string; details?: string; until?: string | null } }>(
    '/api/family/requests',
    { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const user = await needUser(req, reply);
      if (!user) return;
      const m = await membership(user.id, req);
      if (!m) return reply.code(404).send({ error: 'You are not in a family.' });
      const title = clean(req.body?.title, 80);
      if (title.length < 3) return reply.code(400).send({ error: 'Say what to pray for.' });
      const until = typeof req.body?.until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.until) ? req.body.until : null;
      const { data, error } = await db
        .from('family_requests')
        .insert({ family_id: m.family_id, user_id: user.id, author_name: m.name, title, details: clean(req.body?.details, 400) || null, until })
        .select('id')
        .single();
      if (error) throw error;
      await quietly(notifyFamily(m.family_id, user.id, { title: `${m.name} asked the family to pray 🙏`, body: `${title}. It's in your prayer tonight.` }));
      return { id: data.id };
    },
  );

  async function ownRequest(req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const user = await needUser(req, reply);
    if (!user) return null;
    const m = await membership(user.id, req);
    const { data: r } = await db.from('family_requests').select('id, family_id, user_id, title, status').eq('id', req.params.id).maybeSingle();
    if (!m || !r || r.family_id !== m.family_id) {
      reply.code(404).send({ error: 'That request is not in your family.' });
      return null;
    }
    return { user, m, r };
  }

  app.post<{ Params: { id: string }; Body: { note?: string } }>('/api/family/requests/:id/answered', async (req, reply) => {
    const own = await ownRequest(req, reply);
    if (!own) return;
    if (own.r.status === 'answered') return { ok: true };
    await db.from('family_requests').update({ status: 'answered', answered_note: clean(req.body?.note, 400) || null, answered_at: new Date().toISOString() }).eq('id', own.r.id);
    const { count } = await db.from('family_request_prayers').select('day', { count: 'exact', head: true }).eq('request_id', own.r.id);
    await quietly(
      notifyFamily(own.m.family_id, own.user.id, {
        title: `🙌 Answered: ${own.r.title}`,
        body: count ? `The family prayed for it ${count === 1 ? 'once' : `${count} times`}. Praise God!` : 'Praise God!',
      }),
    );
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>('/api/family/requests/:id', async (req, reply) => {
    const own = await ownRequest(req, reply);
    if (!own) return;
    const { data: fam } = await db.from('families').select('owner_id').eq('id', own.m.family_id).single();
    if (own.r.user_id !== own.user.id && fam?.owner_id !== own.user.id) return reply.code(403).send({ error: 'Only the person who asked can remove this.' });
    await db.from('family_requests').delete().eq('id', own.r.id);
    return { ok: true };
  });

  // ---- Leaving -------------------------------------------------------------------------------
  app.post('/api/family/leave', async (req, reply) => {
    const user = await needUser(req, reply);
    if (!user) return;
    const m = await membership(user.id, req);
    if (!m) return { ok: true };
    await db.from('family_members').delete().eq('user_id', user.id);
    await db.from('family_relations').delete().eq('family_id', m.family_id).or(`user_id.eq.${user.id},other_id.eq.${user.id}`);
    const { data: left } = await db.from('family_members').select('user_id').eq('family_id', m.family_id).order('joined_at').limit(1);
    if (!left?.length) await db.from('families').delete().eq('id', m.family_id);
    else {
      // the family keeps going; the longest-standing member looks after it
      const { data: fam } = await db.from('families').select('owner_id').eq('id', m.family_id).single();
      if (fam?.owner_id === user.id) await db.from('families').update({ owner_id: left[0].user_id }).eq('id', m.family_id);
    }
    return { ok: true };
  });

  // ---- Invite page (opens the app, or the store) ------------------------------------------
  app.get<{ Params: { code: string } }>('/f/:code', async (req, reply) => {
    const fam = await byCode(req.params.code);
    reply.type('text/html; charset=utf-8');
    if (!fam) {
      return reply.code(404).send(layout('Joanna', 'Joanna Family', `<div class="doc"><h1>This family invite is no longer valid</h1><p class="muted">Ask the person who sent it for a new link.</p></div>`));
    }
    const { data: owner } = await db.from('family_members').select('name').eq('user_id', fam.owner_id ?? '').maybeSingle();
    const android = /android/i.test(req.headers['user-agent'] ?? '');
    const store = android ? PLAY_URL : (process.env.APP_STORE_URL ?? '/');
    const code = encodeURIComponent(fam.invite_code);
    const n = escapeHtml(fam.name);
    return reply.send(
      layout(
        `${n} · Joanna`,
        `Join ${n} on Joanna and pray for each other every night.`,
        `<section class="hero">
  <p class="soon">${escapeHtml((owner?.name as string) || 'Someone')} invited you to join</p>
  <h1>${n}</h1>
  <p>Pray for each other by name every night, from wherever you are.</p>
  <a class="cta" href="joanna://family-join/${code}">Open in Joanna</a>
  <p class="soon">Don't have Joanna yet? <a style="color:var(--moon)" href="${escapeHtml(store)}">Get it free</a>, then open this link again, or go to the Family tab, tap <b>Join a family</b> and enter:</p>
  <p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:4px 0">${escapeHtml(fam.invite_code)}</p>
</section>`,
      ),
    );
  });
}
