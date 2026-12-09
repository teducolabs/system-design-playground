import React from 'react';
import ReactDOM from 'react-dom/client';
import 'reactflow/dist/style.css';
import App from './App';
import { validateCatalog } from './catalog';
import { cleanupLegacyStorage } from './services/localStore';

cleanupLegacyStorage();

if (import.meta.env.DEV) {
  const catalogErrors = validateCatalog();
  if (catalogErrors.length > 0) {
    console.error('[catalog] Inconsistent catalog data:', catalogErrors);
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
