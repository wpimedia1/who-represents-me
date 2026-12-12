import { pages } from './pages.mjs';
export function SiteFooter() {
  return <footer className="site-footer"><p>Independent civic lookup. Not a government website.</p><nav aria-label="Site information">{pages.filter(p => p.heading && !p.noindex).map(p => <a key={p.path} href={p.path}>{({ '/about': 'About', '/how-it-works': 'How it works', '/data-sources': 'Data sources', '/privacy': 'Privacy' })[p.path]}</a>)}</nav><p>Map data <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>. <a href="/">Find representatives</a></p></footer>;
}
export function InformationPage({ path }) {
  const page = pages.find(p => p.path === path && p.heading) || pages.find(p => p.path === '/404');
  return <><header className="topbar"><a className="brand" href="/">My Rep</a><a href="/" className="info-cta">Find representatives</a></header><main className="info-page"><p className="eyebrow">MY-REP.APP</p><h1>{page.heading}</h1><p className="subtle">Last reviewed <time dateTime={page.updated}>{new Date(page.updated).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}</time></p>{page.sections.map(s => <section key={s.heading}><h2>{s.heading}</h2><p>{s.text}</p>{s.links && <ul>{s.links.map(([label, href]) => <li key={href}><a href={href}>{label}</a></li>)}</ul>}</section>)}</main></>;
}
