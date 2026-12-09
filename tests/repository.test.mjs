import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

test('frontend and lockfile do not depend on the parent repository', () => {
  const pkg = JSON.parse(readFileSync('frontend/package.json'));
  const lock = JSON.parse(readFileSync('frontend/package-lock.json'));
  assert(!pkg.dependencies['my-rep-production']);
  assert(!lock.packages['..']);
  assert(!lock.packages['node_modules/my-rep-production']);
});
test('there is only one supported runtime and hosting adapter', () => {
  for (const p of ['server.py', 'streamlit_app.py', 'Dockerfile', 'compose.yaml', 'requirements.txt', 'frontend/worker/index.js', 'frontend/scripts/prepare-sites-build.mjs']) assert(!existsSync(p), `Obsolete runtime: ${p}`);
  const config = JSON.parse(readFileSync('wrangler.jsonc'));
  assert.equal(config.main, 'cloudflare/index.ts'); assert(!config.account_id);
  assert.equal(config.workers_dev, false, 'The maintained deployment must use its custom domain only');
  assert.equal(config.preview_urls, false, 'Public preview URLs must remain disabled');
  assert.deepEqual(config.routes, [{ pattern: 'my-rep.app', custom_domain: true }, { pattern: 'www.my-rep.app', custom_domain: true }]);
  const dev = JSON.parse(readFileSync('.devcontainer/devcontainer.json', 'utf8').replace(/^\uFEFF/, ''));
  assert(dev.image.includes('javascript-node')); assert.equal(dev.postAttachCommand, 'npm run dev');
});
test('current UI and metadata source use My Rep, not the old name', () => {
  for (const file of readdirSync('frontend/src').filter(f => /\.(jsx|mjs)$/.test(f))) assert(!/Who Represents Me/i.test(readFileSync(`frontend/src/${file}`, 'utf8')), file);
  assert(readFileSync('README.md', 'utf8').includes('# My Rep'));
});

test('direct Wrangler deployment builds assets from a fresh checkout', () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc'));
  const pkg = JSON.parse(readFileSync('package.json'));
  assert.equal(config.build.command, 'npm run build:assets');
  assert.equal(config.keep_vars, true, 'Connected deploys must preserve owner-managed dashboard variables');
  assert.match(pkg.scripts['build:assets'], /npm --prefix frontend ci/);
  assert.match(pkg.scripts['build:assets'], /build:production/);
  assert(!/wrangler|types|npm run build(?:\s|$)/.test(pkg.scripts['build:assets']), 'The Wrangler hook must not recursively invoke Wrangler');
  assert.equal(config.assets.directory, './frontend/dist/client');
});
test('document links resolve to existing repository files', () => {
  for (const dir of ['.', 'frontend']) for (const name of readdirSync(dir).filter(f => f.endsWith('.md'))) {
    const file = path.join(dir, name);
    for (const match of readFileSync(file, 'utf8').matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      if (/^(https?:|#)/.test(match[1])) continue;
      assert(existsSync(path.resolve(dir, match[1].split('#')[0])), `${file}: ${match[1]}`);
    }
  }
});
