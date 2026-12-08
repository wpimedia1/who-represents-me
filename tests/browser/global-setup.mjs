import { unstable_dev } from 'wrangler';

export default async function setup() {
  if (process.env.BASE_URL) return;
  // Own and dispose the runtime directly; Windows shell-tree termination can hang.
  const worker = await unstable_dev('cloudflare/index.ts', {
    config: 'wrangler.jsonc', local: true, ip: '127.0.0.1', port: 8790,
    vars: { LOCAL_DEV: 'true' }, persist: false, logLevel: 'error',
    experimental: { disableExperimentalWarning: true, watch: false },
  });
  return () => worker.stop();
}
