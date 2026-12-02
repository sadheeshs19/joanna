import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Voices:
// - edge-tts (free, no key): what everyone hears by default, and the fallback if a paid voice fails
//   or its daily budget is used up.
// - Google Chirp 3 HD (paid) only with PREMIUM_VOICE=google and GOOGLE_TTS_API_KEY set.
// - ElevenLabs (paid) only with PREMIUM_VOICE=elevenlabs and ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID set.
const XI_KEY = process.env.ELEVENLABS_API_KEY ?? '';
const XI_VOICE = process.env.ELEVENLABS_VOICE_ID ?? '';
const XI_MODEL = process.env.ELEVENLABS_MODEL ?? 'eleven_multilingual_v2';
const XI_SPEED = Number(process.env.ELEVENLABS_SPEED ?? 0.9);

const EDGE_VOICE = process.env.TTS_VOICE ?? 'en-US-AvaNeural';
const EDGE_RATE = process.env.TTS_RATE ?? '-12%';

// Free-voice choice per prayer language (English uses TTS_VOICE above).
const EDGE_VOICES: Record<string, string> = {
  es: 'es-MX-DaliaNeural',
  pt: 'pt-BR-FranciscaNeural',
  fil: 'fil-PH-BlessicaNeural',
  hi: 'hi-IN-SwaraNeural',
  ta: 'ta-IN-PallaviNeural',
  ml: 'ml-IN-SobhanaNeural',
  te: 'te-IN-ShrutiNeural',
  fr: 'fr-FR-DeniseNeural',
  kn: 'kn-IN-SapnaNeural',
  mr: 'mr-IN-AarohiNeural',
  bn: 'bn-IN-TanishaaNeural',
  ko: 'ko-KR-SunHiNeural',
  id: 'id-ID-GadisNeural',
  vi: 'vi-VN-HoaiMyNeural',
  zh: 'zh-CN-XiaoxiaoNeural',
  sw: 'sw-KE-ZuriNeural',
  af: 'af-ZA-AdriNeural',
  de: 'de-DE-KatjaNeural',
  it: 'it-IT-ElsaNeural',
  pl: 'pl-PL-ZofiaNeural',
  nl: 'nl-NL-ColetteNeural',
  ro: 'ro-RO-AlinaNeural',
  ru: 'ru-RU-SvetlanaNeural',
  uk: 'uk-UA-PolinaNeural',
};
// Languages the ElevenLabs model above speaks well; the others always use the free voice.
const XI_LANGUAGES = new Set((process.env.ELEVENLABS_LANGUAGES ?? 'en,es,pt,fil,hi,ta,fr').split(',').map((l) => l.trim()));

const xiConfigured = XI_KEY.length > 0 && XI_VOICE.length > 0;

// Google Cloud Text-to-Speech, Chirp 3 HD voices.
const G_KEY = (process.env.GOOGLE_TTS_API_KEY ?? '').trim();
// How each kind of prayer is read: its pace, and how much silence it leaves (bedtime and sleep
// prayers breathe between sentences; daytime prayers just between paragraphs).
export type Style = 'bedtime' | 'sleep' | 'kids' | 'day' | 'flat';
const G_PACE: Record<Style, number> = {
  bedtime: Number(process.env.GOOGLE_TTS_RATE_BEDTIME ?? 0.88),
  sleep: Number(process.env.GOOGLE_TTS_RATE_SLEEP ?? 0.82),
  kids: Number(process.env.GOOGLE_TTS_RATE_KIDS ?? 0.9),
  day: Number(process.env.GOOGLE_TTS_RATE_DAY ?? 0.95),
  // how every prayer was read before, for comparing on the admin page
  flat: Number(process.env.GOOGLE_TTS_RATE ?? 0.92),
};
const EDGE_PACE: Record<Style, string> = { bedtime: '-14%', sleep: '-20%', kids: '-10%', day: '-6%', flat: EDGE_RATE };

/**
 * Chirp 3 HD reads pause tags in its "markup" input: a long pause between paragraphs and,
 * for bedtime and sleep, a short one after each sentence, so the prayer breathes.
 */
export function withPauses(text: string, style: Style) {
  if (style === 'flat') return null;
  const sentencePause = style === 'bedtime' || style === 'sleep';
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((para) => {
      const p = para.replace(/\s+/g, ' ').trim();
      // the pause goes after the sentence's punctuation, not before a closing quote or bracket
      return sentencePause ? p.replace(/([.!?…]["”’)]?)\s+(?=\S)/g, '$1 [pause short] ') : p;
    })
    .filter(Boolean)
    .join(style === 'sleep' ? ' [pause long] [pause long] ' : ' [pause long] ');
}
// Locales where Chirp 3 HD doesn't take pause tags (none of Joanna's languages today, kept in case).
const NO_PAUSE_LOCALES = new Set(['he-IL', 'ro-RO', 'hu-HU', 'cs-CZ', 'el-GR', 'pa-IN']);
const googleConfigured = G_KEY.length > 0;
// Chirp 3 HD locale for each prayer language; languages not listed use the free voice.
const G_LOCALES: Record<string, string> = (() => {
  const all: Record<string, string> = { en: 'en-US', es: 'es-US', pt: 'pt-BR', fr: 'fr-FR', de: 'de-DE', it: 'it-IT', hi: 'hi-IN', ta: 'ta-IN', te: 'te-IN', ml: 'ml-IN', kn: 'kn-IN', mr: 'mr-IN', bn: 'bn-IN', ko: 'ko-KR', id: 'id-ID', vi: 'vi-VN', nl: 'nl-NL', pl: 'pl-PL', ru: 'ru-RU', uk: 'uk-UA', zh: 'cmn-CN', sw: 'sw-KE' };
  const want = (process.env.GOOGLE_TTS_LANGUAGES ?? 'en,es,pt,fr,de,it,hi,ta').split(',').map((l) => l.trim());
  return Object.fromEntries(want.filter((l) => all[l]).map((l) => [l, all[l]]));
})();
// Voice names (Chirp 3 HD): calm, warm voices for bedtime. Override with GOOGLE_TTS_VOICES, e.g. {"joanna":"Achernar"}.
const G_VOICES: Record<string, string> = (() => {
  const base: Record<string, string> = { joanna: 'Sulafat', samuel: 'Algieba', grace: 'Vindemiatrix' };
  try {
    return { ...base, ...(JSON.parse(process.env.GOOGLE_TTS_VOICES ?? '{}') as Record<string, string>) };
  } catch {
    return base;
  }
})();

// Which paid voice subscribers hear. Since 2 Dec 2026 everyone hears the free Edge voice: a paid
// voice is used only when PREMIUM_VOICE names it ('google' or 'elevenlabs') and its key is set.
// The Google key stays on the server, so setting PREMIUM_VOICE=google switches Chirp back on.
const PREMIUM_SETTING = (process.env.PREMIUM_VOICE ?? 'edge').trim().toLowerCase();
const PREMIUM: 'google' | 'elevenlabs' | null =
  PREMIUM_SETTING === 'google' && googleConfigured ? 'google' : PREMIUM_SETTING === 'elevenlabs' && xiConfigured ? 'elevenlabs' : null;
export const premiumVoiceConfigured = PREMIUM !== null;
export const premiumProvider = PREMIUM;

// Voices a Premium listener can choose. 'joanna' is the default everyone hears.
// ElevenLabs voice ids come from ELEVENLABS_VOICE_IDS, for example {"samuel":"abc123","grace":"def456"};
// a choice without an id uses the default ElevenLabs voice. In English, the free voice changes too.
export const VOICE_CHOICES = ['joanna', 'samuel', 'grace'] as const;
export type VoiceChoice = (typeof VOICE_CHOICES)[number];
const EDGE_ENGLISH: Record<VoiceChoice, string> = {
  joanna: EDGE_VOICE,
  samuel: process.env.TTS_VOICE_SAMUEL ?? 'en-US-AndrewNeural',
  grace: process.env.TTS_VOICE_GRACE ?? 'en-GB-SoniaNeural',
};
const XI_VOICES: Record<string, string> = (() => {
  try {
    return JSON.parse(process.env.ELEVENLABS_VOICE_IDS ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
})();

export function voiceChoice(v: unknown): VoiceChoice {
  return VOICE_CHOICES.includes(v as VoiceChoice) ? (v as VoiceChoice) : 'joanna';
}

export type Provider = 'elevenlabs' | 'google' | 'edge';
export type Spoken = { audio: Buffer; voice: Provider };

async function elevenLabs(text: string, choice: VoiceChoice): Promise<Buffer> {
  const id = (choice !== 'joanna' && XI_VOICES[choice]) || XI_VOICE;
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(id)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': XI_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({
      text,
      model_id: XI_MODEL,
      voice_settings: { stability: 0.65, similarity_boost: 0.75, style: 0, speed: XI_SPEED },
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Split text into pieces Google accepts (under 5,000 bytes each, with room for pause tags), at paragraph or sentence breaks. */
function pieces(text: string, max = 3600): string[] {
  const out: string[] = [];
  let cur = '';
  const push = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = '';
  };
  for (const para of text.split(/\n\s*\n/)) {
    const add = (part: string, sep: string) => {
      if (Buffer.byteLength(cur + sep + part) > max) push();
      cur = cur ? cur + sep + part : part;
    };
    if (Buffer.byteLength(para) <= max) add(para, '\n\n');
    else for (const sentence of para.split(/(?<=[.!?])\s+/)) add(sentence, ' ');
  }
  push();
  return out;
}

async function googleOnce(input: { text: string } | { markup: string }, locale: string, name: string, pace: number | null): Promise<Response> {
  return fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(G_KEY)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      input,
      voice: { languageCode: locale, name: `${locale}-Chirp3-HD-${name}` },
      audioConfig: { audioEncoding: 'MP3', ...(pace ? { speakingRate: pace } : {}) },
    }),
  });
}

async function google(text: string, lang: string, choice: VoiceChoice, nameOverride?: string, style: Style = 'bedtime'): Promise<Buffer> {
  // Grace is the British voice in English, as with the free voices.
  const locale = lang === 'en' && choice === 'grace' ? 'en-GB' : G_LOCALES[lang];
  const name = nameOverride ?? G_VOICES[choice] ?? G_VOICES.joanna;
  const pace = G_PACE[style];
  const parts = await Promise.all(
    pieces(text).map(async (part) => {
      const markup = NO_PAUSE_LOCALES.has(locale) ? null : withPauses(part, style);
      // Try the gentlest way first; if Google turns something down, step back to plainer reading.
      const tries: [{ text: string } | { markup: string }, number | null][] = [
        ...(markup ? ([[{ markup }, pace]] as [{ markup: string }, number][]) : []),
        [{ text: part }, pace],
        [{ text: part }, null],
      ];
      let res: Response | null = null;
      for (const [input, p] of tries) {
        res = await googleOnce(input, locale, name, p);
        if (res.status !== 400) break;
      }
      if (!res!.ok) throw new Error(`Google TTS ${res!.status}: ${(await res!.text()).slice(0, 200)}`);
      const data = (await res!.json()) as { audioContent?: string };
      if (!data.audioContent) throw new Error('Google TTS returned no audio');
      return Buffer.from(data.audioContent, 'base64');
    }),
  );
  // MP3 pieces play back to back when joined.
  return Buffer.concat(parts);
}

async function edge(text: string, lang: string, choice: VoiceChoice, style: Style = 'bedtime'): Promise<Buffer> {
  const voice = lang === 'en' ? EDGE_ENGLISH[choice] : EDGE_VOICES[lang] ?? EDGE_VOICE;
  const file = join(tmpdir(), `joanna-${randomUUID()}.mp3`);
  await new Promise<void>((resolve, reject) => {
    const proc = spawn('edge-tts', ['--voice', voice, `--rate=${EDGE_PACE[style]}`, '--text', text, '--write-media', file]);
    let stderr = '';
    proc.stderr.on('data', (d) => (stderr += d.toString()));
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`edge-tts exited ${code}: ${stderr}`))));
  });
  try {
    return await readFile(file);
  } finally {
    unlink(file).catch(() => {});
  }
}

/** Read the prayer aloud. `premium` asks for the paid voice; it quietly falls back to the free one. */
export async function speak(
  text: string,
  premium = true,
  onFallback?: (err: unknown) => void,
  lang = 'en',
  choice: VoiceChoice = 'joanna',
  style: Style = 'bedtime',
): Promise<Spoken> {
  const provider = providerFor(premium, lang);
  if (provider === 'google') {
    try {
      return { audio: await google(text, lang, choice, undefined, style), voice: 'google' };
    } catch (err) {
      onFallback?.(err);
    }
  } else if (provider === 'elevenlabs') {
    try {
      return { audio: await elevenLabs(text, choice), voice: 'elevenlabs' };
    } catch (err) {
      onFallback?.(err);
    }
  }
  return { audio: await edge(text, lang, choice, style), voice: 'edge' };
}

/** Which provider `speak` would use, so a shared recording can be matched to it. */
export function providerFor(premium: boolean, lang: string): Provider {
  if (!premium) return 'edge';
  if (PREMIUM === 'google' && G_LOCALES[lang]) return 'google';
  if (PREMIUM === 'elevenlabs' && XI_LANGUAGES.has(lang)) return 'elevenlabs';
  return 'edge';
}

/** For the admin page: one short passage read by a given provider, voice and style, to compare. */
export async function sample(provider: Provider, text: string, choice: VoiceChoice, name?: string, style: Style = 'flat'): Promise<Buffer> {
  if (provider === 'google') {
    if (!googleConfigured) throw new Error('GOOGLE_TTS_API_KEY is not set');
    return google(text, 'en', choice, name && /^[A-Za-z]{3,20}$/.test(name) ? name : undefined, style);
  }
  if (provider === 'elevenlabs') {
    if (!xiConfigured) throw new Error('ElevenLabs is not set up');
    return elevenLabs(text, choice);
  }
  return edge(text, 'en', choice, style);
}

/** The reading style for a kind of prayer. */
export function styleFor(kind: string): Style {
  if (kind === 'sleep') return 'sleep';
  if (kind === 'kids') return 'kids';
  if (kind === 'morning' || kind === 'now') return 'day';
  return 'bedtime';
}
