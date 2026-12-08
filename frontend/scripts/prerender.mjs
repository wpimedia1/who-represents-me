import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { render } from '../dist/prerender/entry-server.js';
import { pages, updated } from '../src/pages.mjs';
const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const config = JSON.parse(await readFile(path.join(root, 'wrangler.jsonc'), 'utf8'));
const site = config.vars.SITE_URL;
const production = process.argv.includes('--production');
let parsed; try { parsed = new URL(site); } catch { throw new Error('A valid SITE_URL is required.'); }
if (parsed.protocol !== 'https:' || parsed.pathname !== '/' || parsed.search || parsed.hash || parsed.username || parsed.password || /localhost|example\.|placeholder/.test(parsed.hostname)) throw new Error('SITE_URL must be the real HTTPS origin.');
const out = path.join(root, 'frontend/dist/client');
const template = await readFile(path.join(out, 'index.html'), 'utf8');
const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const hashes = [];
for (const page of pages) {
  const canonical = new URL(page.path, site).href;
  const schema = JSON.stringify({ '@context': 'https://schema.org', '@type': page.path === '/' ? 'WebSite' : 'WebPage', name: page.path === '/' ? 'My Rep' : page.title, description: page.description, url: canonical, inLanguage: 'en-US', dateModified: updated, ...(page.path !== '/' ? { isPartOf: { '@type': 'WebSite', name: 'My Rep', url: site } } : {}) }).replaceAll('<', '\\u003c');
  hashes.push(`'sha256-${createHash('sha256').update(schema).digest('base64')}'`);
  const metadata = `<title>${escape(page.title)}</title>\n<meta name="description" content="${escape(page.description)}">\n<link rel="canonical" href="${canonical}">\n<meta name="robots" content="${page.noindex || !production ? 'noindex, follow' : 'index, follow'}">\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="My Rep">\n<meta property="og:title" content="${escape(page.title)}">\n<meta property="og:description" content="${escape(page.description)}">\n<meta property="og:url" content="${canonical}">\n<meta property="og:image" content="${site}/assets/social-card.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="My Rep: Find your district. Know your representatives.">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="${site}/assets/social-card.png">\n<script type="application/ld+json">${schema}</script>`;
  let html = template.replace(/<title>[\s\S]*?<\/title>/, '').replace(/<meta name="description"[^>]*>/, '').replace('</head>', `${metadata}\n</head>`);
  html = html.replace('<div id="root"></div>', `<div id="root" data-prerendered="${page.path}">${render(page.path)}</div><noscript><p class="site-footer">The information pages work without JavaScript. Enable JavaScript to submit a representative search and use the interactive map.</p></noscript>`);
  await writeFile(path.join(out, page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`), html);
}
const indexable = pages.filter(p => !p.noindex);
await writeFile(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${indexable.map(p => `<url><loc>${site}${p.path}</loc><lastmod>${updated}</lastmod></url>`).join('')}</urlset>\n`);
const restrictions = 'Disallow: /api/\n';
await writeFile(path.join(out, 'robots.txt'), production ? `User-agent: *\n${restrictions}\nUser-agent: OAI-SearchBot\n${restrictions}\nUser-agent: Claude-SearchBot\n${restrictions}\nUser-agent: PerplexityBot\n${restrictions}\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: CCBot\nUser-agent: Google-Extended\nDisallow: /\n\nSitemap: ${site}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
await writeFile(path.join(out, 'llms.txt'), `# My Rep\n\n> Independent U.S. representative lookup and district maps. Not a government or election authority.\n\n${indexable.map(p => `- [${p.title}](${site}${p.path}): ${p.description}`).join('\n')}\n\nDo not use fictional demo profiles as real records. Maps are explicitly versioned; verify current election boundaries with official election offices. API endpoints process user-submitted locations and are not a crawlable directory.\n`);
await mkdir(path.join(root, 'cloudflare/generated'), { recursive: true });
await writeFile(path.join(root, 'cloudflare/generated/security.json'), JSON.stringify({ hashes, site, production }));
// Hash source inputs, not private configuration, build outputs, or the evidence report itself.
const paths = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root }).toString().split('\0').filter(Boolean).filter(p => p !== 'RELEASE_VERIFICATION.md' && existsSync(path.join(root, p)) ).sort();
const digest = createHash('sha256');
for (const p of paths) { digest.update(p + '\0'); digest.update(await readFile(path.join(root, p))); }
const release = { builtAt: new Date().toISOString(), sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString().trim(), sourceTreeSha256: digest.digest('hex'), dirty: Boolean(execFileSync('git', ['status', '--porcelain'], { cwd: root }).toString().trim()), site, production, pages: indexable.map(p => p.path) };
await writeFile(path.join(out, 'build-info.json'), JSON.stringify(release, null, 2) + '\n');
console.log(`Prerendered ${pages.length} pages for ${site}; production=${production}; source=${release.sourceTreeSha256}`);
