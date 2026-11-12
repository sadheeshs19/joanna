// The page family and friends see when they open a prayer link. No app needed.

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export type InviteView = {
  token: string;
  fromName: string;
  title: string | null;
  details: string | null;
  status: 'open' | 'answered' | 'closed';
  answeredNote: string | null;
  count: number;
  justPrayed: boolean;
  appStoreUrl: string;
  /** The visitor is on Android: show the Google Play link instead. */
  android?: boolean;
};

export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.joannaprayer.app';

const VERSE = {
  text: 'In every thing by prayer and supplication with thanksgiving let your requests be made known unto God.',
  ref: 'Philippians 4:6',
};

export function renderInvitePage(v: InviteView) {
  const from = escapeHtml(v.fromName || 'Someone');
  const heading =
    v.status === 'answered'
      ? `${from}'s prayer was answered 🙏`
      : v.title
        ? `Please pray for ${escapeHtml(v.title)}.`
        : `${from} is going through something and would be grateful for your prayers.`;
  const people = v.count === 1 ? '1 person has prayed' : `${v.count} people have prayed`;

  const action =
    v.status === 'closed'
      ? `<p class="soft">This prayer request is no longer open.</p>`
      : v.justPrayed
        ? `<p class="thanks">Thank you for praying. ${escapeHtml(v.fromName || 'They')} will see that you did.</p>`
        : v.status === 'open'
          ? `<form method="post" action="/p/${escapeHtml(v.token)}/prayed">
      <label for="name">Your first name (so ${from} knows)</label>
      <input id="name" name="name" maxlength="40" autocomplete="given-name" placeholder="Grace">
      <button type="submit">I prayed</button>
    </form>`
          : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pray for ${from} · Joanna</title>
<meta name="robots" content="noindex">
<meta property="og:title" content="${from} asked you to pray">
<meta property="og:description" content="Tap to pray along. No app needed.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Lora:wght@400;500&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
  :root { --night:#2E3550; --raised:#3A4263; --moon:#F4F1EA; --soft:#B9C0DE; --muted:#DCE0F0; }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; background:var(--night); color:var(--moon); font-family:Inter, system-ui, sans-serif; }
  main { max-width:480px; margin:0 auto; padding:40px 24px 32px; display:flex; flex-direction:column; gap:22px; }
  .from { color:var(--muted); font-size:14px; }
  h1 { font-family:Lora, Georgia, serif; font-weight:500; font-size:30px; line-height:1.3; margin:0; }
  .details { color:var(--muted); font-size:15px; line-height:1.55; margin:0; }
  .note { font-family:Lora, Georgia, serif; font-style:italic; color:var(--muted); margin:0; }
  blockquote { margin:0; border-top:1px solid #3F4870; padding-top:18px; font-family:Lora, Georgia, serif; font-size:16px; line-height:1.55; color:var(--muted); }
  cite { display:block; margin-top:8px; font-family:Inter, sans-serif; font-style:normal; font-size:13px; color:var(--soft); }
  form { display:flex; flex-direction:column; gap:10px; }
  label { font-size:13px; color:var(--soft); }
  input { height:48px; border-radius:12px; border:1px solid #5A6288; background:var(--raised); color:var(--moon); padding:0 14px; font:inherit; font-size:16px; }
  button { height:56px; border-radius:28px; border:none; background:var(--moon); color:var(--night); font:inherit; font-size:17px; font-weight:600; cursor:pointer; }
  .count, .soft { text-align:center; color:var(--soft); font-size:13px; margin:0; }
  .thanks { text-align:center; font-size:16px; margin:0; }
  .app { background:var(--raised); border-radius:16px; padding:16px; display:flex; flex-direction:column; gap:10px; font-size:14px; line-height:1.5; }
  .app a { color:var(--moon); font-weight:600; }
</style>
</head>
<body>
<main>
  <p class="from">${from} asked you to pray</p>
  <h1>${heading}</h1>
  ${v.title && v.details ? `<p class="details">${escapeHtml(v.details)}</p>` : ''}
  ${v.status === 'answered' && v.answeredNote ? `<p class="note">“${escapeHtml(v.answeredNote)}”</p>` : ''}
  <blockquote>“${VERSE.text}”<cite>${VERSE.ref}</cite></blockquote>
  ${action}
  <p class="count">${people} · no app needed</p>
  <div class="app">
    <span>Get a nightly prayer with your own family's names in it.</span>
    ${v.android ? `<a href="${PLAY_URL}">Get Joanna on Google Play →</a>` : `<a href="${escapeHtml(v.appStoreUrl)}">Get Joanna on the App Store →</a>`}
  </div>
</main>
</body>
</html>`;
}

export function renderNotFound() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Joanna</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#2E3550;color:#F4F1EA;font-family:system-ui,sans-serif;padding:24px;text-align:center">
<p>This prayer link was not found. It may have been removed.</p></body></html>`;
}
