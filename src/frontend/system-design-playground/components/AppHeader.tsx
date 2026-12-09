import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Network } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const navClass = ({ isActive }: { isActive: boolean }) =>
  `h-8 inline-flex items-center px-3 rounded-lg text-[13px] font-medium transition-colors ${
    isActive ? 'bg-gray-100 text-ink' : 'text-muted hover:text-ink hover:bg-gray-50'
  }`;

/** Thanh trên cho các trang ngoài editor (projects, compare, settings) */
export const AppHeader: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  return (
    <header className="h-14 shrink-0 bg-white border-b border-border flex items-center gap-4 px-6">
      <Link to="/projects" className="flex items-center gap-2">
        <span className="w-7 h-7 rounded-lg bg-ink flex items-center justify-center">
          <Network className="w-4 h-4 text-white" />
        </span>
        <span className="text-[15px] font-bold text-ink tracking-tight">SystemPlay</span>
      </Link>
      <nav className="flex items-center gap-1">
        <NavLink to="/projects" className={navClass}>
          Projects
        </NavLink>
        <NavLink to="/editor" className={navClass}>
          Editor
        </NavLink>
        <NavLink to="/settings" className={navClass}>
          Settings
        </NavLink>
      </nav>
      <div className="ml-auto flex items-center gap-3">
        <span className="text-[12px] text-muted hidden sm:inline">{user?.email}</span>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/login');
          }}
          className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-[13px] text-muted hover:text-ink hover:bg-gray-50"
          title="Sign out"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </div>
    </header>
  );
};
