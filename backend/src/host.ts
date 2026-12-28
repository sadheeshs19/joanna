// Where the server is running. Render keeps one process alive all day; Amplify starts copies when
// requests arrive and may freeze or stop them as soon as the reply is sent. Everything that differs
// between the two goes through this file, and without Amplify's variable nothing changes.
import type { FastifyRequest } from 'fastify';

type Env = Record<string, string | undefined>;

/** Amplify's compute runtime tells the server where to listen with this variable; Render never sets it. */
export function isAmplify(env: Env = process.env) {
  return Boolean(env.AWS_LAMBDA_HTTP_ENDPOINT);
}
export const onAmplify = isAmplify();

/** Amplify's launcher puts the address in HOST and PORT. Render: all addresses, on PORT. */
export function listenAddress(env: Env = process.env) {
  return { host: isAmplify(env) ? (env.HOST ?? '127.0.0.1') : '0.0.0.0', port: Number(env.PORT ?? 3000) };
}

/**
 * Which proxies to believe for the visitor's address. On Amplify, AWS's Node adapter documents the
 * visitor as the fourth entry from the end of X-Forwarded-For; anything before it was typed by the
 * caller. Written as a function because Fastify 5 treats the number 4 as "trust nobody", which
 * would make every visitor share one address, and so one rate limit.
 */
export function proxyTrust(amplify = onAmplify): true | ((address: string, hop: number) => boolean) {
  return amplify ? (_address, hop) => hop < 4 : true;
}

/** Two-letter country: Cloudflare adds it in front of Render, CloudFront in front of Amplify. */
export function countryOf(req: Pick<FastifyRequest, 'headers'>, amplify = onAmplify): string | undefined {
  const c = req.headers[amplify ? 'cloudfront-viewer-country' : 'cf-ipcountry'];
  return typeof c === 'string' ? c : undefined;
}

/**
 * Work the visitor needn't wait for, such as a notification. Render finishes it after the reply.
 * On Amplify the server can be frozen at that point, so the reply waits for it.
 * A failure never fails the request; `work` should log its own errors.
 */
export async function afterReply(work: PromiseLike<unknown>, amplify = onAmplify): Promise<void> {
  const done = Promise.resolve(work).catch(() => {});
  if (amplify) await done;
}
