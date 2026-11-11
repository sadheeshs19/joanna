// "Someone prayed for you" notifications, sent through Expo's push service.

export type PrayedNotice = { count: number; name: string; title: string | null };

const MILESTONES = new Set([5, 10, 25, 50, 100, 250, 500]);
const SUMMARY_GAP_MS = 60 * 60 * 1000; // after the first two, at most one summary an hour

/**
 * Decide what to say for the latest "I prayed".
 * 1st and 2nd: each person by name. After that: one summary with the count,
 * at milestones or when an hour has passed since the last notification.
 */
export function prayedMessage(n: PrayedNotice, lastNotifiedAt: Date | null, now = new Date()): string | null {
  const what = n.title?.trim() ? n.title.trim() : 'your request';
  const who = n.name.trim() || 'Someone';
  if (n.count <= 1) return `🙏 ${who} prayed for ${what}`;
  if (n.count === 2) return `🙏 ${who} also prayed for ${what}`;
  const due = !lastNotifiedAt || now.getTime() - lastNotifiedAt.getTime() >= SUMMARY_GAP_MS;
  if (MILESTONES.has(n.count) || due) return `🙏 ${n.count} people have prayed for ${what}`;
  return null;
}

export function isExpoToken(t: unknown): t is string {
  return typeof t === 'string' && /^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/.test(t);
}

/** Send one message to a list of Expo push tokens. Returns the tokens Apple/Google say are no longer valid. */
export async function sendPush(tokens: string[], body: string, data: Record<string, string>) {
  if (!tokens.length) return [];
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(tokens.map((to) => ({ to, title: 'Joanna', body, data, sound: 'default' }))),
  });
  if (!res.ok) throw new Error(`Push failed (${res.status})`);
  const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
  return (json.data ?? []).flatMap((r, i) => (r.status === 'error' && r.details?.error === 'DeviceNotRegistered' ? [tokens[i]] : []));
}
