import React from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppHeader } from './components/AppHeader';
import { ToastContainer } from './components/Toast';
import { LoginPage } from './pages/LoginPage';
import { ProjectListPage } from './pages/ProjectListPage';
import { SettingsPage } from './pages/SettingsPage';
import { EditorPage } from './pages/EditorPage';
import { ComparePage } from './pages/ComparePage';

/** Khung cho các trang thường: thanh trên + nội dung cuộn */
const PageShell: React.FC = () => (
  <div className="flex flex-col h-screen overflow-hidden bg-canvas text-ink font-sans">
    <AppHeader />
    <Outlet />
  </div>
);

const App: React.FC = () => (
  <BrowserRouter>
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <ProtectedRoute>
              <Outlet />
            </ProtectedRoute>
          }
        >
          {/* Editor chiếm toàn màn hình, các thanh điều khiển nổi trên canvas */}
          <Route path="/editor" element={<EditorPage />} />
          <Route element={<PageShell />}>
            <Route path="/" element={<Navigate to="/projects" replace />} />
            <Route path="/projects" element={<ProjectListPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/projects" replace />} />
          </Route>
        </Route>
      </Routes>
      <ToastContainer />
    </AuthProvider>
  </BrowserRouter>
);

export default App;
