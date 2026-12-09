import React, { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Camera,
  ChevronDown,
  Download,
  FileCode2,
  FolderOpen,
  GitBranch,
  History,
  LogOut,
  MoreHorizontal,
  Network,
  Pause,
  Play,
  RotateCcw,
  Save,
  Settings,
  Settings2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SPEED_OPTIONS, useLiveSimStore } from '../../stores/useLiveSimStore';
import { useDocumentStore, useIsDirty } from '../../stores/useDocumentStore';
import { LOAD_PROFILES, isLoadProfileId } from '../../simulation/loadProfiles';
import { useAuth } from '../../contexts/AuthContext';
import { Divider, FloatingPanel, IconButton, Popover } from './ui';
import { EventLog, SimulationSettings } from './SimPopovers';

/** Thanh điều khiển mô phỏng: chạy/tạm dừng, đặt lại, tốc độ, kịch bản tải, chụp ảnh, sự kiện, cài đặt */
export const SimBar: React.FC<{ onExportPng: () => void }> = ({ onExportPng }) => {
  const status = useLiveSimStore((s) => s.status);
  const speed = useLiveSimStore((s) => s.speed);
  const play = useLiveSimStore((s) => s.play);
  const pause = useLiveSimStore((s) => s.pause);
  const stop = useLiveSimStore((s) => s.stop);
  const setSpeed = useLiveSimStore((s) => s.setSpeed);
  const loadProfile = useLiveSimStore((s) => s.loadProfile);
  const setLoadProfile = useLiveSimStore((s) => s.setLoadProfile);
  const multiplier = useLiveSimStore((s) => s.snapshot?.loadMultiplier ?? 1);
  const unreadEvents = useLiveSimStore((s) => s.unreadEvents);
  const failedZones = useLiveSimStore((s) => s.failedZones);
  const [popover, setPopover] = useState<'settings' | 'events' | null>(null);
  const closePopover = useCallback(() => setPopover(null), []);
  const running = status === 'running';

  return (
    <FloatingPanel className="flex items-center gap-1 p-1.5">
      <Link to="/projects" className="flex items-center gap-2 pl-1.5 pr-2" title="All projects">
        <span className="w-7 h-7 rounded-lg bg-ink flex items-center justify-center">
          <Network className="w-4 h-4 text-white" />
        </span>
        <span className="text-[14px] font-bold text-ink tracking-tight hidden xl:inline">SystemPlay</span>
      </Link>
      <Divider />
      <button
        type="button"
        onClick={() => (running ? pause() : play())}
        className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-[13px] font-semibold transition-colors ${
          running ? 'bg-blue-50 text-primary hover:bg-blue-100' : 'bg-primary text-white hover:bg-primary-hover'
        }`}
        title={running ? 'Pause simulation (Space)' : 'Run live simulation (Space)'}
      >
        {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        {running ? 'Pause' : status === 'paused' ? 'Resume' : 'Run'}
      </button>
      <IconButton label="Reset simulation" onClick={stop} disabled={status === 'stopped'}>
        <RotateCcw className="w-4 h-4" />
      </IconButton>
      <div className="flex items-center h-8 rounded-lg bg-gray-100 p-0.5" role="group" aria-label="Simulation speed">
        {SPEED_OPTIONS.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setSpeed(option)}
            aria-pressed={speed === option}
            className={`h-7 px-2 rounded-md text-[12px] font-medium tabular-nums transition-colors ${
              speed === option ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            {option}×
          </button>
        ))}
      </div>
      <div className="relative">
        <select
          aria-label="Load scenario"
          value={loadProfile}
          onChange={(e) => isLoadProfileId(e.target.value) && setLoadProfile(e.target.value)}
          title={LOAD_PROFILES.find((p) => p.id === loadProfile)?.description}
          className="h-8 appearance-none rounded-lg border border-border bg-white pl-2.5 pr-7 text-[12px] font-medium text-ink outline-none focus:border-primary"
        >
          {LOAD_PROFILES.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.label}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-muted absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>
      {Math.abs(multiplier - 1) > 0.01 && status !== 'stopped' && (
        <span className="px-1.5 text-[12px] font-semibold tabular-nums text-amber-700" title="Current load multiplier">
          ×{multiplier.toFixed(1)}
        </span>
      )}
      {failedZones.length > 0 && (
        <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-[11px] font-medium text-red-700 whitespace-nowrap">
          Zone {failedZones.map((z) => z.toUpperCase()).join(', ')} down
        </span>
      )}
      <Divider />
      <IconButton label="Export diagram as PNG" onClick={onExportPng}>
        <Camera className="w-4 h-4" />
      </IconButton>
      <div className="relative">
        <IconButton
          label="Events"
          active={popover === 'events'}
          onClick={() => setPopover((p) => (p === 'events' ? null : 'events'))}
        >
          <Bell className="w-4 h-4" />
          {unreadEvents > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-[10px] font-bold text-white flex items-center justify-center">
              {unreadEvents > 99 ? '99+' : unreadEvents}
            </span>
          )}
        </IconButton>
        {popover === 'events' && (
          <Popover onClose={closePopover} align="left">
            <EventLog />
          </Popover>
        )}
      </div>
      <div className="relative">
        <IconButton
          label="Simulation settings"
          active={popover === 'settings'}
          onClick={() => setPopover((p) => (p === 'settings' ? null : 'settings'))}
        >
          <Settings2 className="w-4 h-4" />
        </IconButton>
        {popover === 'settings' && (
          <Popover onClose={closePopover} align="left">
            <SimulationSettings />
          </Popover>
        )}
      </div>
    </FloatingPanel>
  );
};

export interface ProjectActions {
  onSave: () => void;
  onSaveVersion: () => void;
  onHistory: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onExportK6: () => void;
  onAnalyze: () => void;
}

const MenuItem: React.FC<{ icon: React.ReactNode; label: string; hint?: string; onClick: () => void; disabled?: boolean }> = ({
  icon,
  label,
  hint,
  onClick,
  disabled,
}) => (
  <button
    type="button"
    role="menuitem"
    disabled={disabled}
    onClick={onClick}
    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[13px] text-ink hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-transparent"
  >
    <span className="text-muted">{icon}</span>
    <span className="flex-1">{label}</span>
    {hint && <span className="text-[11px] text-gray-400">{hint}</span>}
  </button>
);

/** Thanh dự án bên phải: tên sơ đồ, trạng thái lưu, Save, AI, menu thêm, tài khoản */
export const ProjectBar: React.FC<ProjectActions> = (actions) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const name = useDocumentStore((s) => s.name);
  const diagramId = useDocumentStore((s) => s.diagramId);
  const saving = useDocumentStore((s) => s.saving);
  const rename = useDocumentStore((s) => s.rename);
  const dirty = useIsDirty();
  const [menu, setMenu] = useState<'more' | 'user' | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [editingName, setEditingName] = useState(false);
  const run = (fn: () => void) => () => {
    setMenu(null);
    fn();
  };
  const initials = (user?.fullName || user?.email || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');

  return (
    <FloatingPanel className="flex items-center gap-1 p-1.5">
      <IconButton label="All projects" onClick={() => navigate('/projects')}>
        <FolderOpen className="w-4 h-4" />
      </IconButton>
      <div className="flex items-center gap-1.5 px-1.5 min-w-0">
        {editingName ? (
          <input
            autoFocus
            defaultValue={name}
            onBlur={(e) => {
              rename(e.target.value);
              setEditingName(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') setEditingName(false);
            }}
            className="w-44 h-7 rounded-md border border-primary px-1.5 text-[13px] font-semibold text-ink outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingName(true)}
            className="max-w-[180px] truncate text-[13px] font-semibold text-ink hover:bg-gray-100 rounded-md px-1.5 h-7"
            title="Rename"
          >
            {name}
          </button>
        )}
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dirty ? 'bg-amber-500' : 'bg-emerald-500'}`}
          title={dirty ? (diagramId ? 'Unsaved changes' : 'Local draft — save to keep it in your projects') : 'All changes saved'}
        />
      </div>
      <button
        type="button"
        onClick={actions.onSave}
        disabled={saving}
        className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-ink text-white text-[13px] font-semibold hover:bg-black disabled:opacity-60"
        title="Save (Ctrl+S)"
      >
        <Save className="w-4 h-4" />
        {saving ? 'Saving…' : 'Save'}
      </button>
      <button
        type="button"
        onClick={actions.onAnalyze}
        className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-border text-[13px] font-medium text-ink hover:bg-gray-50"
        title="AI architecture review"
      >
        <Sparkles className="w-4 h-4 text-violet-600" />
        AI
      </button>
      <div className="relative">
        <IconButton label="More" active={menu === 'more'} onClick={() => setMenu((m) => (m === 'more' ? null : 'more'))}>
          <MoreHorizontal className="w-4 h-4" />
        </IconButton>
        {menu === 'more' && (
          <Popover onClose={closeMenu} className="w-60 !p-1.5" align="right">
            <div role="menu">
              <MenuItem icon={<GitBranch className="w-4 h-4" />} label="Save version…" onClick={run(actions.onSaveVersion)} disabled={!diagramId} />
              <MenuItem icon={<History className="w-4 h-4" />} label="Version history" onClick={run(actions.onHistory)} disabled={!diagramId} />
              <div className="h-px bg-border my-1" />
              <MenuItem icon={<Download className="w-4 h-4" />} label="Export JSON" onClick={run(actions.onExportJson)} />
              <MenuItem icon={<Upload className="w-4 h-4" />} label="Import JSON…" onClick={run(actions.onImportJson)} />
              <MenuItem icon={<FileCode2 className="w-4 h-4" />} label="Export k6 load test" hint=".js" onClick={run(actions.onExportK6)} />
            </div>
          </Popover>
        )}
      </div>
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenu((m) => (m === 'user' ? null : 'user'))}
          className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 text-white text-[11px] font-bold flex items-center justify-center"
          title={user?.email ?? 'Account'}
        >
          {initials}
        </button>
        {menu === 'user' && (
          <Popover onClose={closeMenu} className="w-60 !p-1.5" align="right">
            <div className="px-2.5 py-2 border-b border-border mb-1">
              <div className="text-[13px] font-semibold text-ink truncate">{user?.fullName || 'Signed in'}</div>
              <div className="text-[11px] text-muted truncate">{user?.email}</div>
            </div>
            <MenuItem icon={<Settings className="w-4 h-4" />} label="Settings" onClick={run(() => navigate('/settings'))} />
            <MenuItem
              icon={<LogOut className="w-4 h-4" />}
              label="Sign out"
              onClick={run(() => {
                logout();
                navigate('/login');
              })}
            />
          </Popover>
        )}
      </div>
    </FloatingPanel>
  );
};
