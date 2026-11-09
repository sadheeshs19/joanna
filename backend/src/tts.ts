import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Same approach as Already: the edge-tts CLI (pip install edge-tts), no API key needed.
// Calm, slow narration suits prayer. Swap TTS_VOICE for a premium voice later.
const VOICE = process.env.TTS_VOICE ?? 'en-US-AvaNeural';
const RATE = process.env.TTS_RATE ?? '-12%';

export async function speak(text: string): Promise<Buffer> {
  const file = join(tmpdir(), `joanna-${randomUUID()}.mp3`);
  await new Promise<void>((resolve, reject) => {
    const proc = spawn('edge-tts', ['--voice', VOICE, `--rate=${RATE}`, '--text', text, '--write-media', file]);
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
