import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { edgeNode } from './edge-node.js';
import { onAmplify } from './host.js';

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

// Silence between paragraphs for the free voice, as Google's long pause tags did (sleep prayers breathe longest).
const EDGE_PARA_PAUSE_MS: Record<Style, number> = {
  bedtime: Number(process.env.TTS_PAUSE_BEDTIME_MS ?? 1000),
  sleep: Number(process.env.TTS_PAUSE_SLEEP_MS ?? 2000),
  kids: Number(process.env.TTS_PAUSE_KIDS_MS ?? 800),
  day: Number(process.env.TTS_PAUSE_DAY_MS ?? 700),
  flat: 0,
};
// Paragraphs read at the same time; kept low so Edge isn't flooded.
const EDGE_PARALLEL = 4;

// How the free voice is reached: 'cli' is the Python edge-tts command (Render), 'node' needs no Python
// (always used on Amplify). EDGE_TTS_ENGINE=node tries the Node one on Render first.
const EDGE_ENGINE = onAmplify || process.env.EDGE_TTS_ENGINE?.trim().toLowerCase() === 'node' ? 'node' : 'cli';

async function edgeOnce(text: string, voice: string, rate: string): Promise<Buffer> {
  if (EDGE_ENGINE === 'node') return edgeNode(text, voice, rate);
  const file = join(tmpdir(), `joanna-${randomUUID()}.mp3`);
  await new Promise<void>((resolve, reject) => {
    const proc = spawn('edge-tts', ['--voice', voice, `--rate=${rate}`, '--text', text, '--write-media', file]);
    let stderr = '';
    proc.stderr.on('data', (d) => (stderr += d.toString()));
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`edge-tts exited ${code}: ${stderr}`))));
  });
  try {
    const audio = await readFile(file);
    if (audio.length === 0) throw new Error('edge-tts returned no audio');
    return audio;
  } finally {
    unlink(file).catch(() => {});
  }
}

/**
 * Silent MP3 frames matching the first frame of `like` (same version, bitrate and sample rate), lasting about `ms`.
 * A frame with an empty side-info block decodes as silence. Returns nothing if `like` can't be read.
 */
export function mp3Silence(like: Buffer, ms: number): Buffer {
  if (ms <= 0) return Buffer.alloc(0);
  let i = 0;
  if (like.length > 10 && like.toString('latin1', 0, 3) === 'ID3') i = 10 + ((like[6] << 21) | (like[7] << 14) | (like[8] << 7) | like[9]);
  while (i < like.length - 4 && !(like[i] === 0xff && (like[i + 1] & 0xe0) === 0xe0)) i++;
  if (i >= like.length - 4) return Buffer.alloc(0);
  const ver = (like[i + 1] >> 3) & 3; // 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5
  const layer = (like[i + 1] >> 1) & 3; // 1 = Layer III
  const brIdx = (like[i + 2] >> 4) & 15;
  const srIdx = (like[i + 2] >> 2) & 3;
  if (ver === 1 || layer !== 1 || brIdx === 0 || brIdx === 15 || srIdx === 3) return Buffer.alloc(0);
  const kbps = (ver === 3 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[brIdx];
  const rate = ({ 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] } as Record<number, number[]>)[ver][srIdx];
  const perFrame = ver === 3 ? 1152 : 576;
  const size = Math.floor(((ver === 3 ? 144 : 72) * kbps * 1000) / rate);
  const frame = Buffer.alloc(size);
  frame[0] = 0xff;
  frame[1] = like[i + 1] | 0x01; // no CRC
  frame[2] = like[i + 2] & 0xfd; // no padding
  frame[3] = like[i + 3];
  const count = Math.ceil(((ms / 1000) * rate) / perFrame);
  return Buffer.concat(Array.from({ length: count }, () => frame));
}

async function edge(text: string, lang: string, choice: VoiceChoice, style: Style = 'bedtime'): Promise<Buffer> {
  const voice = lang === 'en' ? EDGE_ENGLISH[choice] : EDGE_VOICES[lang] ?? EDGE_VOICE;
  const rate = EDGE_PACE[style];
  const pause = EDGE_PARA_PAUSE_MS[style];
  const paras = text
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (paras.length < 2 || !(pause > 0)) return edgeOnce(text, voice, rate);
  // Each paragraph read on its own (a second try if one fails), then joined with a pause between.
  try {
    const parts: Buffer[] = new Array(paras.length);
    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(EDGE_PARALLEL, paras.length) }, async () => {
        while (next < paras.length) {
          const n = next++;
          parts[n] = await edgeOnce(paras[n], voice, rate).catch(() => edgeOnce(paras[n], voice, rate));
        }
      }),
    );
    const gap = mp3Silence(parts[0], pause);
    return Buffer.concat(parts.flatMap((part, n) => (n === 0 ? [part] : [gap, part])));
  } catch {
    // If reading by paragraph fails, read it all in one go, without the pauses.
    return edgeOnce(text, voice, rate);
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
