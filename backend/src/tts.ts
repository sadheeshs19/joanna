import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Two voices:
// - ElevenLabs (premium, paid per character) when ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID are set.
// - edge-tts (free) otherwise, and as the fallback if ElevenLabs fails or the daily budget is used up.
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

export const premiumVoiceConfigured = XI_KEY.length > 0 && XI_VOICE.length > 0;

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

export type Spoken = { audio: Buffer; voice: 'elevenlabs' | 'edge' };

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

async function edge(text: string, lang: string, choice: VoiceChoice): Promise<Buffer> {
  const voice = lang === 'en' ? EDGE_ENGLISH[choice] : EDGE_VOICES[lang] ?? EDGE_VOICE;
  const file = join(tmpdir(), `joanna-${randomUUID()}.mp3`);
  await new Promise<void>((resolve, reject) => {
    const proc = spawn('edge-tts', ['--voice', voice, `--rate=${EDGE_RATE}`, '--text', text, '--write-media', file]);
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
export async function speak(text: string, premium = true, onFallback?: (err: unknown) => void, lang = 'en', choice: VoiceChoice = 'joanna'): Promise<Spoken> {
  if (premium && premiumVoiceConfigured && XI_LANGUAGES.has(lang)) {
    try {
      return { audio: await elevenLabs(text, choice), voice: 'elevenlabs' };
    } catch (err) {
      onFallback?.(err);
    }
  }
  return { audio: await edge(text, lang, choice), voice: 'edge' };
}

/** Which provider `speak` would use, so a shared recording can be matched to it. */
export function providerFor(premium: boolean, lang: string): Spoken['voice'] {
  return premium && premiumVoiceConfigured && XI_LANGUAGES.has(lang) ? 'elevenlabs' : 'edge';
}
