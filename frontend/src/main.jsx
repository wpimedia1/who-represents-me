import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./App.jsx";
import "./workspace.css";

const path = new URLSearchParams(location.search).get('demo') === '1' ? '/demo' : location.pathname.replace(/\/$/, '') || '/';
const tree = (
  <React.StrictMode>
    <App path={path} />
  </React.StrictMode>
);
const root = document.getElementById('root');
if (root.dataset.prerendered === path) hydrateRoot(root, tree);
else createRoot(root).render(tree);
