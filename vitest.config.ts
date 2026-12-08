import { defineConfig } from 'vitest/config';
import { cloudflareTest } from '@cloudflare/vitest-plugin';
export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' }, miniflare: { bindings: { OPEN_API_KEY: 'test-open', CONGRESS_API_KEY: 'test-congress' } } })],
  test: { include: ['cloudflare/**/*.test.ts'], testTimeout: 15000 },
});
