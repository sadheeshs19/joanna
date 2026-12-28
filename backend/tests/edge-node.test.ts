import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WebSocketServer } from 'ws';
import { MsEdgeTTS } from 'msedge-tts';

import { edgeNode, forSsml, splitForEdge } from '../src/edge-node.js';

test('text is made safe for SSML', () => {
  assert.equal(forSsml('Mum & Dad <3 \u0007ok'), 'Mum &amp; Dad &lt;3  ok');
});

test('long readings are split between words, within the size limit, losing nothing', () => {
  const text = 'प्रभु हमारे साथ है & '.repeat(400).trim();
  const parts = splitForEdge(text);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((p) => Buffer.byteLength(p) <= 4096));
  assert.equal(parts.join(' '), forSsml(text));
  assert.deepEqual(splitForEdge('  \n '), []);
});

/** A stand-in for Microsoft's service that answers each reading as `reply` says. */
async function fakeEdge(reply: 'audio' | 'silent' | 'cut' | 'second-try') {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise((r) => server.once('listening', r));
  const ssml: string[] = [];
  server.on('connection', (ws) =>
    ws.on('message', (raw) => {
      const msg = raw.toString();
      if (!msg.includes('Path:ssml')) return;
      ssml.push(msg);
      const id = /X-RequestId:(\w+)/.exec(msg)![1];
      if (reply === 'second-try' && ssml.length === 1) return ws.close();
      if (reply !== 'silent') {
        const head = Buffer.from(`X-RequestId:${id}\r\nContent-Type:audio/mpeg\r\nPath:audio\r\n`);
        const len = Buffer.alloc(2);
        len.writeUInt16BE(head.length);
        ws.send(Buffer.concat([len, head, Buffer.from(`mp3-${ssml.length};`)]));
      }
      if (reply === 'cut') return ws.close();
      ws.send(`X-RequestId:${id}\r\nPath:turn.end\r\n\r\n{}`);
    }),
  );
  const target = MsEdgeTTS as unknown as { WSS_URL: string };
  const real = target.WSS_URL;
  target.WSS_URL = `ws://127.0.0.1:${(server.address() as { port: number }).port}/`;
  return { ssml, stop: () => ((target.WSS_URL = real), server.clients.forEach((c) => c.terminate()), server.close()) };
}

test('the Node voice asks for the same voice, pace and MP3 format, and joins the pieces', async () => {
  const fake = await fakeEdge('audio');
  try {
    const audio = await edgeNode('peace '.repeat(1000), 'en-US-AvaNeural', '-14%');
    assert.equal(audio.toString(), 'mp3-1;mp3-2;');
    assert.match(fake.ssml[0], /name="en-US-AvaNeural"/);
    assert.match(fake.ssml[0], /rate="-14%"/);
  } finally {
    fake.stop();
  }
});

test('no audio, or audio cut off half way, is an error and never a broken prayer', async () => {
  for (const kind of ['silent', 'cut'] as const) {
    const fake = await fakeEdge(kind);
    try {
      await assert.rejects(edgeNode('Amen.', 'en-US-AvaNeural', '+0%', 1, 1));
      assert.equal(fake.ssml.length, 2); // one more try, then give up
    } finally {
      fake.stop();
    }
  }
});

test('a hang-up is tried again, without repeating or losing words', async () => {
  const fake = await fakeEdge('second-try');
  try {
    assert.equal((await edgeNode('Amen.', 'en-US-AvaNeural', '+0%', 2, 1)).toString(), 'mp3-2;');
    assert.equal(fake.ssml.length, 2);
  } finally {
    fake.stop();
  }
});
