// "Someone prayed for you" notifications, sent through Expo's push service.

export type PrayedNotice = { count: number; name: string; title: string | null };

const MILESTONES = new Set([5, 10, 25, 50, 100, 250, 500]);
const SUMMARY_GAP_MS = 60 * 60 * 1000; // after the first two, at most one summary an hour

export type PrayedMessage = { title: string; body: string };

/**
 * Decide what to say for the latest "I prayed".
 * 1st and 2nd: each person by name. After that: one summary with the count,
 * at milestones or when an hour has passed since the last notification.
 */
export function prayedMessage(n: PrayedNotice, lastNotifiedAt: Date | null, now = new Date()): PrayedMessage | null {
  const body = n.title?.trim() ? `For: ${n.title.trim()}` : 'For: your unspoken request';
  const who = n.name.trim() || 'Someone';
  if (n.count <= 1) return { title: `${who} prayed for you 🙏`, body };
  if (n.count === 2) return { title: `${who} also prayed for you 🙏`, body };
  const due = !lastNotifiedAt || now.getTime() - lastNotifiedAt.getTime() >= SUMMARY_GAP_MS;
  if (MILESTONES.has(n.count) || due) return { title: `${n.count} people have prayed for you 🙏`, body };
  return null;
}

export function isExpoToken(t: unknown): t is string {
  return typeof t === 'string' && /^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/.test(t);
}

/** Send one message to a list of Expo push tokens. Returns the tokens Apple/Google say are no longer valid. */
export async function sendPush(tokens: string[], msg: PrayedMessage, data: Record<string, string>) {
  if (!tokens.length) return [];
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(tokens.map((to) => ({ to, title: msg.title, body: msg.body, data, sound: 'default' }))),
  });
  if (!res.ok) throw new Error(`Push failed (${res.status})`);
  const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
  return (json.data ?? []).flatMap((r, i) => (r.status === 'error' && r.details?.error === 'DeviceNotRegistered' ? [tokens[i]] : []));
}
