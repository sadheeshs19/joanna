// The free Edge voice without Python. Amplify runs Node only, so the `edge-tts` command that Render
// installs with pip isn't there; this speaks to the same Microsoft service from Node.
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

// The service refuses longer texts; the edge-tts command splits at the same size.
const MAX_BYTES = 4096;

/** Text made safe to put inside SSML: no control characters, and & < > escaped. */
export function forSsml(text: string) {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Pieces of at most `max` bytes once escaped, split between words. */
export function splitForEdge(text: string, max = MAX_BYTES): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of forSsml(text).split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && Buffer.byteLength(next) > max) {
      out.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

async function readPart(part: string, voice: string, rate: string): Promise<Buffer> {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 10_000, synthesisTimeoutMs: 30_000 });
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const audio: Buffer[] = [];
    for await (const chunk of tts.toStream(part, { rate }).audioStream) audio.push(chunk as Buffer);
    if (!audio.length) throw new Error('Edge voice returned no audio');
    return Buffer.concat(audio);
  } finally {
    tts.close();
  }
}

/**
 * Read text aloud as an MP3. The service sometimes hangs up without a word, so each piece gets
 * `retries` more tries, waiting a little longer each time, as the edge-tts command does.
 */
export async function edgeNode(text: string, voice: string, rate: string, retries = 2, waitMs = 1000): Promise<Buffer> {
  const parts = splitForEdge(text);
  if (!parts.length) throw new Error('Edge voice: nothing to read');
  const audio: Buffer[] = [];
  for (const part of parts) {
    for (let n = 0; ; n++) {
      try {
        audio.push(await readPart(part, voice, rate));
        break;
      } catch (err) {
        if (n >= retries) throw err;
        await new Promise((r) => setTimeout(r, waitMs * 2 ** n));
      }
    }
  }
  return Buffer.concat(audio);
}
