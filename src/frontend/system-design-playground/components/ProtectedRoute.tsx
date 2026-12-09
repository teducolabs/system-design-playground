import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { BrandMark } from './BrandLogo';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * Protected Route - only allows access when authenticated
 * Redirects to /login if not signed in
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // Show loading state while checking authentication
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-brand-navy" role="status" aria-live="polite">
        <div className="flex flex-col items-center text-center">
          <BrandMark className="w-14 h-14 mb-5" />
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-2 border-white/15 border-t-brand-cyan mb-4"></div>
          <p className="text-slate-300 text-sm">Checking authentication...</p>
        </div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!isAuthenticated) {
    // Save the location user was trying to access
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Render children if authenticated
  return <>{children}</>;
};
