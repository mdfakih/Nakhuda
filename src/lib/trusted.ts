/**
 * The one Trusted Types policy on this site. build/security.ts allows it by name and allows no other,
 * so no script here can turn a string into code, markup or a script address.
 */
export const WORKER_POLICY = 'nakhuda-worker';

interface ScriptUrlPolicy {
  createScriptURL(url: string): unknown;
}
interface PolicyFactory {
  createPolicy(name: string, rules: { createScriptURL(url: string): string }): ScriptUrlPolicy;
}

function sameOriginUrl(url: string): string {
  const target = new URL(url, location.href);
  if (target.origin !== location.origin) throw new TypeError(`Refused a worker from another origin: ${target.origin}`);
  return target.href;
}

let policy: ScriptUrlPolicy | undefined;

/**
 * Use with Vite's `?worker&url` import:
 *   import url from './forms.worker.ts?worker&url';
 *   new Worker(trustedWorkerUrl(url), { type: 'module' });
 */
export function trustedWorkerUrl(url: string): string {
  const factory = (globalThis as { trustedTypes?: PolicyFactory }).trustedTypes;
  if (!factory) return sameOriginUrl(url);
  // A second createPolicy call with the same name would be refused, so the policy is kept.
  policy ??= factory.createPolicy(WORKER_POLICY, { createScriptURL: sameOriginUrl });
  return policy.createScriptURL(url) as string;
}
