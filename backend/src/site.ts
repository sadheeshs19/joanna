// Joanna's small public website: home, privacy policy and support.
// Served by the backend, so it works on the free Render address or a custom domain.

const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL ?? '';
const UPDATED = '6 December 2026';

export function layout(title: string, description: string, body: string) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,500;1,400&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
  :root { --parchment:#F3ECE2; --paper:#FBF7F1; --border:#E4D6C2; --ink:#3B2A1A; --brown:#6E5233; --night:#2E3550; --moon:#F4F1EA; --soft:#B9C0DE; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--parchment); color:var(--ink); font-family:Inter, system-ui, sans-serif; line-height:1.6; }
  a { color:var(--night); }
  header { max-width:880px; margin:0 auto; padding:20px 24px; display:flex; justify-content:space-between; align-items:center; gap:16px; flex-wrap:wrap; }
  .brand { font-family:Lora, Georgia, serif; font-size:24px; font-weight:500; text-decoration:none; color:var(--ink); }
  nav { display:flex; gap:18px; font-size:14px; }
  nav a { color:var(--brown); text-decoration:none; }
  nav a:hover { color:var(--ink); }
  main { max-width:880px; margin:0 auto; padding:8px 24px 64px; }
  h1, h2, h3 { font-family:Lora, Georgia, serif; font-weight:500; line-height:1.25; }
  .hero { background:var(--night); color:var(--moon); border-radius:28px; padding:56px 32px; text-align:center; display:flex; flex-direction:column; gap:18px; align-items:center; }
  .hero h1 { font-size:clamp(30px, 5vw, 44px); margin:0; max-width:640px; }
  .hero p { color:var(--soft); margin:0; max-width:520px; font-size:17px; }
  .quote { font-family:Lora, Georgia, serif; font-style:italic; font-size:19px; color:var(--moon); max-width:560px; }
  .cta { display:inline-block; background:var(--moon); color:var(--night); padding:14px 26px; border-radius:999px; font-weight:600; text-decoration:none; }
  .soon { font-size:13px; color:var(--soft); }
  .grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:16px; margin-top:32px; }
  .card { background:var(--paper); border:1px solid var(--border); border-radius:20px; padding:22px; }
  .card h3 { margin:0 0 6px; font-size:20px; }
  .card p { margin:0; color:var(--brown); font-size:15px; }
  .meaning { text-align:center; margin:48px auto 0; max-width:600px; color:var(--brown); }
  .meaning h2 { color:var(--ink); }
  .doc { background:var(--paper); border:1px solid var(--border); border-radius:20px; padding:28px clamp(20px, 4vw, 40px); }
  .doc h1 { margin-top:0; }
  .doc h2 { font-size:21px; margin-top:28px; }
  .muted { color:var(--brown); font-size:14px; }
  .help { background:var(--night); color:var(--moon); border-radius:16px; padding:18px 20px; }
  .help a { color:var(--moon); }
  footer { max-width:880px; margin:0 auto; padding:24px; font-size:13px; color:var(--brown); display:flex; gap:16px; flex-wrap:wrap; justify-content:space-between; }
  footer a { color:var(--brown); }
</style>
</head>
<body>
<header>
  <a class="brand" href="/">Joanna</a>
  <nav aria-label="Main"><a href="/">Home</a><a href="/privacy">Privacy</a><a href="/support">Support</a></nav>
</header>
<main>
${body}
</main>
<footer>
  <span>© 2026 Joanna · Bedtime prayer &amp; Bible</span>
  <span><a href="/privacy">Privacy policy</a> · <a href="/support">Support</a></span>
</footer>
</body>
</html>`;
}

function contactLine() {
  return SUPPORT_EMAIL
    ? `email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`
    : 'use the Help and support option in the app’s Settings';
}

export function renderHome() {
  return layout(
    'Joanna: Bedtime Prayer & Bible',
    'A personal bedtime prayer every night, spoken with your name and your family’s names.',
    `<section class="hero">
  <h1>Fall asleep covered in prayer, for you and the people you love.</h1>
  <p>Every night, Joanna speaks a prayer made for you, with your name, your family’s names and what’s on your heart.</p>
  <p class="quote">“Lord, watch over Misa tonight, and give Mom peace before Friday.”</p>
  <span class="soon">Coming soon to the App Store</span>
</section>

<section class="grid" aria-label="Features">
  <div class="card"><h3>A prayer for tonight</h3><p>A new spoken prayer each night, with calm soundscapes and a sleep timer.</p></div>
  <div class="card"><h3>Pray now</h3><p>Type what is happening, an interview, a worry, good news, and hear a prayer for that moment.</p></div>
  <div class="card"><h3>Prayer journal</h3><p>Keep your requests, name them in your prayers each night, and remember how they were answered.</p></div>
  <div class="card"><h3>Family prays along</h3><p>Send a prayer link. Family tap “I prayed”, no app needed.</p></div>
  <div class="card"><h3>Verses to share</h3><p>Beautiful King James verse cards for WhatsApp and Instagram.</p></div>
  <div class="card"><h3>Your tradition</h3><p>Catholic, Protestant or simply Christian, prayers are worded to fit.</p></div>
</section>

<section class="meaning">
  <h2>Why “Joanna”?</h2>
  <p>Joanna means “God is gracious”. She followed Jesus, supported His ministry, and was among the first to share the news of the resurrection (Luke 8:3, Luke 24:10). Joanna helps you bring your family before God every night, trusting in His grace.</p>
</section>`,
  );
}

export function renderPrivacy() {
  return layout(
    'Privacy policy · Joanna',
    'How the Joanna app handles your information.',
    `<article class="doc">
<h1>Privacy policy</h1>
<p class="muted">Last updated ${UPDATED}</p>
<p>Joanna is a prayer app. We collect as little as we can, never sell your information and show no ads.</p>

<h2>What stays on your phone</h2>
<p>Your name, your family’s names, your intentions and your prayer journal are stored on your phone. You can erase them anytime in Settings → Erase my data on this phone. You can use Joanna without an account.</p>

<h2>If you sign in</h2>
<p>Signing in with Apple or Google is optional. If you sign in, we receive your email address (or Apple’s private relay address) and a user ID from Apple or Google, and we save your name, family names, intentions and prayer journal to your account with our storage provider (Supabase) so they come back on a new phone. Your subscription is linked to your account through RevenueCat. We never see your Apple or Google password. You can delete your account and everything saved with it anytime in Settings → Delete account.</p>

<h2>What is sent to create your prayers</h2>
<p>To write a prayer, the app sends our server your first name, your family members’ names and relations, your chosen intentions and tradition, your open prayer requests that you include in tonight’s prayer, and, for “Pray now”, what you type. The server uses Anthropic’s Claude to write the prayer text and a text-to-speech service to read it aloud. The audio file is stored with our storage provider (Supabase) so it can play on your phone. These prayer details are used only to create your prayer, not for advertising or profiling.</p>

<h2>Prayer invite links</h2>
<p>When you choose to share a request, the request title, optional details and your first name are saved so the link page can show them. If you mark it as an unspoken request, only your first name is shared. People who open your link can tap “I prayed” and may add their first name. You can close a link or mark it answered from the app.</p>

<h2>Prayer circles</h2>
<p>If you join or start a prayer circle, we save that you are a member, the name you show in the circle, and anything you post there (comments, an update, the circle’s name and description and its pinned verse). Other members of a private circle can see your name and posts. Each night, a short spoken prayer for each circle is written by Anthropic’s Claude from the circle’s name, description, verse and update, and saved so everyone in the circle hears the same prayer. To keep circles safe, what you write is checked by an automated filter, which uses Anthropic’s Claude, before it appears; reports and blocks are saved so we can review them. When you pray with a circle, we count it against your random device identifier, without your name. Leaving a circle or deleting a comment removes it; deleting your account removes your memberships, posts and circles you started.</p>

<h2>Your age range (optional)</h2>
<p>When you set up Joanna, or later in Settings, you can choose an age range such as 25–34. It is saved with your random device identifier, never with your name, and we only look at it as a total (for example, how many people are 25–34), to understand who uses Joanna. You can change it or remove it in Settings at any time.</p>

<h2>Your country</h2>
<p>When the app talks to our server, we save the country it is used in (for example, “United States”) with your random device identifier, never with your name, to understand where Joanna is used. We work out the country from the connection and do not save your IP address. We only look at it as a total, such as how many phones are in each country.</p>

<h2>Which store you got Joanna from</h2>
<p>When you make an account, we note whether it was made in the iPhone app (App Store) or the Android app (Google Play). We work this out from the app's sign-in and save only that one word with your account, nothing about your phone. We only look at it as a total, such as how many people signed up from each store on a given day.</p>

<h2>A random device identifier</h2>
<p>The app creates a random identifier for your install so the server can show you the counts for your own links and limit misuse.</p>

<h2>How the app is used (analytics)</h2>
<p>To see where the app is hard to use and make it better, the app sends PostHog, our analytics provider, which screens are opened and a few steps such as finishing setup, seeing the plans, starting a trial or signing in. These come with your random device identifier, and if you sign in, your account’s user ID (never your email or name), plus the app version, phone model, operating system and the country worked out from the connection. Never your name, your family’s names, your intentions, your journal or prayer words, or anything you type. For a small share of sessions, PostHog also keeps a screen recording of how the app was used, with all text, text fields and pictures hidden. This is not used for advertising.</p>

<h2>Purchases</h2>
<p>Subscriptions are handled by Apple and RevenueCat. We do not see your payment details.</p>

<h2>Notifications</h2>
<p>Morning and evening reminders are scheduled on your phone. If you allow notifications, the app also saves a notification address for your phone on our server, so we can tell you when someone taps “I prayed” on one of your prayer links. You can turn notifications off anytime in your phone’s settings.</p>

<h2>Safety</h2>
<p>If something you type in “Pray now” suggests you may be in danger, the app shows crisis helpline information along with a prayer. Joanna is not counselling or medical care.</p>

<h2>Children</h2>
<p>Joanna is not directed at children under 13.</p>

<h2>Deleting your data</h2>
<p>Erase everything on your phone from Settings, and delete your account from Settings → Delete account. To delete prayer links or audio stored on our server, ${contactLine()} with the approximate date, and we will remove it.</p>

<h2>Changes</h2>
<p>If this policy changes, we will update this page and the date above.</p>
</article>`,
  );
}

export function renderSupport() {
  return layout(
    'Support · Joanna',
    'Help with the Joanna prayer app.',
    `<article class="doc">
<h1>Help and support</h1>
<p>We’re glad you’re here. For anything not answered below, ${contactLine()}.</p>

<div class="help">
  <strong>If you are in danger or thinking about ending your life,</strong> please reach out now: call your local emergency number, call or text <a href="tel:988">988</a> in the US, call Tele-MANAS <a href="tel:14416">14416</a> in India, or find a helpline at <a href="https://findahelpline.com">findahelpline.com</a>.
</div>

<h2>My prayer takes a while to start</h2>
<p>Each prayer is written and voiced just for you, which can take up to a minute, especially the first one of the day.</p>

<h2>How do I add or remove family?</h2>
<p>Open the Family tab to add someone. Tap a name to change it or remove it.</p>

<h2>How do prayer links work?</h2>
<p>In your journal, tap “Invite to pray” on a request. Anyone who opens the link can tap “I prayed”, and you’ll see who prayed. Choose “Unspoken request” to ask for prayer without sharing details.</p>

<h2>How do I cancel my subscription?</h2>
<p>On iPhone: Settings → your name → Subscriptions → Joanna → Cancel. On Android: Google Play → your profile → Payments &amp; subscriptions → Subscriptions → Joanna → Cancel. Deleting the app does not cancel it.</p>

<h2>I changed phones</h2>
<p>Sign in with the same Apple or Google account on your new phone, and your names, family and journal come back. Tap Restore purchase in Joanna’s Settings to restore your subscription.</p>

<h2>How do I delete my account?</h2>
<p>See <a href="/delete-account">Delete your Joanna account</a>.</p>
</article>`,
  );
}

export function renderDeleteAccount() {
  return layout(
    'Delete your account · Joanna',
    'How to delete your Joanna account and data.',
    `<article class="doc">
<h1>Delete your Joanna account</h1>
<p>Joanna (Joanna: Bedtime Prayers) is made by a small independent team. You can delete your account and everything saved with it at any time.</p>

<h2>In the app</h2>
<ol>
  <li>Open Joanna and tap Settings.</li>
  <li>Tap <strong>Delete account</strong> and confirm.</li>
</ol>
<p>Your account is deleted right away, together with everything saved to it: your name, family names, intentions and prayer journal. Joanna also clears this information from your phone.</p>

<h2>Without the app</h2>
<p>If you no longer have the app, ${contactLine()} from the email address you signed in with and ask us to delete your account. We delete it within 30 days and confirm by email.</p>

<h2 id="data">Delete some data without deleting your account</h2>
<ul>
  <li>Family names and intentions: tap a name in the Family tab and choose Remove, or change intentions in Settings.</li>
  <li>Everything on this phone: Settings → Erase my data.</li>
  <li>Prayer links or saved prayer audio: ${contactLine()} and we delete them within 30 days.</li>
</ul>

<h2>What is deleted, and what is kept</h2>
<ul>
  <li>Deleted right away: your account (email and sign-in ID), name, family names, intentions and prayer journal, your prayer circle memberships and posts, and circles you started.</li>
  <li>Prayer links you shared and recent prayer audio are not tied to your account. To have them deleted, ${contactLine()} and we will delete them within 30 days.</li>
  <li>Purchase records are kept by Apple, Google and RevenueCat as required for billing and tax. Deleting your account does not cancel a subscription; cancel it in the App Store or Google Play.</li>
</ul>
</article>`,
  );
}

export function renderCommunity() {
  return layout(
    'Community guidelines · Joanna',
    'How we keep Joanna prayer circles kind and safe.',
    `<article class="doc">
<h1>Prayer circle guidelines</h1>
<p class="muted">Last updated ${UPDATED}</p>
<p>Prayer circles are places to pray together and encourage one another. To keep them that way, everyone who posts agrees to these guidelines.</p>
<h2>What is welcome</h2>
<ul>
  <li>Prayers, Bible verses, thanks and words of encouragement.</li>
  <li>News about the people you are praying for, shared with their permission.</li>
  <li>Christians of every tradition, in any language.</li>
</ul>
<h2>What is not allowed</h2>
<ul>
  <li>Insults, harassment, bullying, hate or mocking anyone’s faith.</li>
  <li>Sexual content, violence or threats.</li>
  <li>Links, adverts, selling, fundraising or spam.</li>
  <li>Phone numbers, addresses or other private details, yours or anyone else’s.</li>
  <li>Pretending to be someone else.</li>
</ul>
<h2>How we keep circles safe</h2>
<ul>
  <li>You need to sign in to start or join a private circle and to post.</li>
  <li>Every comment, update and circle name is checked by an automated filter before anyone sees it.</li>
  <li>Anyone can report a comment or circle from the ⋯ menu. A comment reported by several people is hidden straight away.</li>
  <li>Anyone can block another person, and they will no longer see that person’s comments.</li>
  <li>We review reports within 24 hours, remove content that breaks these guidelines, and stop people who break them from posting.</li>
  <li>The person who started a circle can remove comments in it.</li>
</ul>
<h2>If someone is in danger</h2>
<p>Circles are not watched live. If you or someone else is in danger, contact your local emergency number or a crisis line now. In the US, call or text 988. Elsewhere, find a helpline at <a href="https://findahelpline.com">findahelpline.com</a>.</p>
<h2>Contact</h2>
<p>To report something urgent, ${contactLine()}.</p>
</article>`,
  );
}
