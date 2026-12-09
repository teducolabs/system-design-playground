import React from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AppHeader } from './components/AppHeader';
import { ToastContainer } from './components/Toast';
import { ConsentBanner } from './components/ConsentBanner';
import { LandingPage } from './pages/LandingPage';
import { ProjectListPage } from './pages/ProjectListPage';
import { SettingsPage } from './pages/SettingsPage';
import { EditorPage } from './pages/EditorPage';
import { ComparePage } from './pages/ComparePage';

/** Layout for regular pages: top bar + scrollable content */
const PageShell: React.FC = () => (
  <div className="flex flex-col h-screen overflow-hidden bg-canvas text-ink font-sans">
    <AppHeader />
    <Outlet />
  </div>
);

/** No sign-in: every page is public; projects are owned by an anonymous guest id (kept with the visitor's consent) */
const App: React.FC = () => (
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<LandingPage />} />
      {/* Editor is full-screen, with controls floating over the canvas */}
      <Route path="/editor" element={<EditorPage />} />
      <Route element={<PageShell />}>
        <Route path="/projects" element={<ProjectListPage />} />
        <Route path="/compare" element={<ComparePage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    <ConsentBanner />
    <ToastContainer />
  </BrowserRouter>
);

export default App;
