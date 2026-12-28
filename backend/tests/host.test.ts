import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { test, type TestContext } from 'node:test';
import Fastify from 'fastify';

import { afterReply, countryOf, isAmplify, listenAddress, proxyTrust } from '../src/host.js';

test('Render keeps listening on every address; Amplify uses the address it is given', () => {
  assert.deepEqual(listenAddress({ PORT: '10000', HOST: 'ignored' }), { host: '0.0.0.0', port: 10000 });
  assert.deepEqual(listenAddress({}), { host: '0.0.0.0', port: 3000 });
  assert.equal(isAmplify({}), false);
  assert.deepEqual(listenAddress({ AWS_LAMBDA_HTTP_ENDPOINT: 'localhost:8080', HOST: 'localhost', PORT: '8080' }), { host: 'localhost', port: 8080 });
});

test('the country is read only from the network actually in front of the server', () => {
  const req = { headers: { 'cf-ipcountry': 'IN', 'cloudfront-viewer-country': 'US' } };
  assert.equal(countryOf(req, false), 'IN');
  assert.equal(countryOf(req, true), 'US');
  assert.equal(countryOf({ headers: {} }, true), undefined);
});

test('visitor address on Amplify: fourth from the end, so typed-in addresses are ignored', async () => {
  const ipFor = async (amplify: boolean) => {
    const app = Fastify({ trustProxy: proxyTrust(amplify) });
    app.get('/', async (req) => req.ip);
    const res = await app.inject({ url: '/', headers: { 'x-forwarded-for': '6.6.6.6, 203.0.113.9, 10.0.0.1, 10.0.0.2, 10.0.0.3' } });
    await app.close();
    return res.body;
  };
  assert.equal(await ipFor(true), '203.0.113.9');
  assert.equal(await ipFor(false), '6.6.6.6'); // Render: as before
});

test('work after the reply is waited for on Amplify only, and never fails the request', async () => {
  let done = false;
  const slow = () => new Promise<void>((r) => setTimeout(() => ((done = true), r()), 20));
  await afterReply(slow(), false);
  assert.equal(done, false);
  await afterReply(slow(), true);
  assert.equal(done, true);
  await afterReply(Promise.reject(new Error('push is down')), true);
});

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number };
      s.close(() => resolve(port));
    });
  });

async function start(t: TestContext, env: Record<string, string>) {
  const port = await freePort();
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    // Port 9 refuses at once: these checks must not need a database.
    env: { PATH: process.env.PATH, PORT: String(port), HOST: '127.0.0.1', SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'test', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  t.after(() => child.kill('SIGKILL'));
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) return { base, log: () => log };
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Server did not start: ${log}`);
}

test('the whole server starts on Render and on Amplify, and maintenance needs its key', async (t) => {
  const [render, amplify] = await Promise.all([
    start(t, {}),
    start(t, { AWS_LAMBDA_HTTP_ENDPOINT: 'localhost:1', MAINTENANCE_KEY: 'right-key' }),
  ]);
  const call = (base: string, key?: string) =>
    fetch(`${base}/internal/maintenance`, { method: 'POST', headers: key === undefined ? {} : { 'x-maintenance-key': key } }).then((r) => r.status);
  assert.equal(await call(render.base, ''), 404); // no key set: closed, even for an empty key
  assert.equal(await call(amplify.base), 404);
  assert.equal(await call(amplify.base, 'wrong-key'), 404);
  assert.equal(await call(amplify.base, 'right-key'), 500); // let in, then stopped by the missing database
  // Only Render saves the ready-made circles as it starts.
  assert.match(render.log(), /ready-made prayer circles/);
  assert.doesNotMatch(amplify.log(), /ready-made prayer circles/);
});
