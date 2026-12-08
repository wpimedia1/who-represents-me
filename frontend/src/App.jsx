import { lazy, Suspense, useEffect, useState } from 'react';
import LiveWorkspace from "./LiveWorkspace.jsx";
import { InformationPage, SiteFooter } from './InformationPage.jsx';
const Workspace = lazy(() => import('./Workspace.jsx'));

function Demo() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? <Suspense fallback={<p role="status">Loading the clearly labeled sample workspace...</p>}><Workspace /></Suspense> : <main className="info-page"><h1>Sample district workspace</h1><p>Fictional profiles and bills demonstrate the interface. They are not live representative records.</p><p role="status">Loading the sample workspace...</p><a href="/">Find your actual representatives</a></main>;
}
export function App({ path = '/' }) {
  return <>{path === '/' ? <LiveWorkspace /> : path === '/demo' ? <Demo /> : <InformationPage path={path} />}<SiteFooter /></>;
}
