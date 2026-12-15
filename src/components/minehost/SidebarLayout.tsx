import React, { useState } from 'react';
import {
  LayoutDashboard,
  Sliders,
  Puzzle,
  Terminal,
  BookOpen,
  Github,
  LogOut,
  Menu,
  X,
  UploadCloud,
  Users,
  Gauge,
  Bell,
} from 'lucide-react';
import type { GitHubRepoSummary, GitHubUserProfile, NavSection } from '../../types/minehost';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarLayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  connected: boolean;
  connectingOAuth: boolean;
  user: GitHubUserProfile | null;
  googleUser?: {
    displayName: string | null;
    email: string | null;
    photoURL: string | null;
  } | null;
  selectedRepo: GitHubRepoSummary | null;
  serverStatus: 'offline' | 'starting' | 'online';
  deploying: boolean;
  pendingFriendPings?: number;
  isFriendOnlyMode?: boolean;
  onOpenNotifications?: () => void;
  onSignOutGoogle?: () => void;
  onConnectGitHub: () => void;
  onDisconnectGitHub: () => void;
  onQuickDeploy: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'performance', label: 'Performance', icon: Gauge },
  { id: 'friends', label: 'Friends & Access', icon: Users },
  { id: 'config', label: 'Server Config', icon: Sliders },
  { id: 'plugins', label: 'Plugins', icon: Puzzle },
  { id: 'logs', label: 'Workflow & Logs', icon: Terminal },
  { id: 'setup', label: 'Setup Guide', icon: BookOpen },
];

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  performance: 'Performance Optimizer',
  friends: 'Friends & App Access',
  config: 'Server Configuration',
  plugins: 'Plugin Management',
  logs: 'Workflow & Logs',
  setup: 'OAuth & Networking Setup',
};

export function SidebarLayout({
  activeSection,
  onNavigate,
  connected,
  connectingOAuth,
  user,
  googleUser,
  selectedRepo,
  serverStatus,
  deploying,
  pendingFriendPings = 0,
  isFriendOnlyMode = false,
  onOpenNotifications,
  onSignOutGoogle,
  onConnectGitHub,
  onDisconnectGitHub,
  onQuickDeploy,
  children,
}: SidebarLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelectNav = (id: NavSection) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar (248px) — Admin / Full workspace only */}
      {!isFriendOnlyMode && (
        <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:w-[248px] lg:shrink-0 lg:flex-col border-r border-slate-800/90 bg-[#0E131D]">
          <div className="h-16 px-5 flex items-center border-b border-slate-800/90">
            <a
              href="#dashboard"
              onClick={(e) => {
                e.preventDefault();
                handleSelectNav('dashboard');
              }}
              className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2.5"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 text-emerald-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2L3 7v10l9 5 9-5V7l-9-5z" />
                <path d="M12 22V12" />
                <path d="M12 12L3 7" />
                <path d="M12 12l9-5" />
              </svg>
              <span>MineHost GitHub</span>
            </a>
          </div>

          <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  className={`w-full min-h-[40px] px-3 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-slate-800/90 text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.id === 'friends' && pendingFriendPings > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[11px] font-bold">
                      {pendingFriendPings}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-800/90 space-y-3">
            <div className="text-xs text-slate-400 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span>Role</span>
                <span className="text-emerald-400 font-semibold">Main Admin</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Server Host</span>
                <span className={connected ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                  {connected ? 'Linked' : 'Not Linked'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Server</span>
                <span
                  className={
                    serverStatus === 'online'
                      ? 'text-emerald-400 font-medium'
                      : serverStatus === 'starting'
                      ? 'text-amber-400 font-medium'
                      : 'text-slate-500'
                  }
                >
                  {serverStatus === 'online' ? 'Online' : serverStatus === 'starting' ? 'Starting' : 'Offline'}
                </span>
              </div>
            </div>

            {googleUser && (
              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {googleUser.photoURL ? (
                    <img
                      src={googleUser.photoURL}
                      alt={`${googleUser.displayName || 'Admin'} avatar`}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full border border-slate-700 shrink-0 object-cover"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center justify-center shrink-0">
                      {(googleUser.displayName || googleUser.email || 'A').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-200 truncate">
                      {googleUser.displayName || 'Main Admin'}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {googleUser.email}
                    </p>
                  </div>
                </div>
                {onSignOutGoogle && (
                  <button
                    type="button"
                    aria-label="Sign out Google account"
                    onClick={onSignOutGoogle}
                    className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-100 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {connected && user && (
              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-300 truncate">Host: @{user.login}</p>
                  <p className="text-[11px] text-slate-500 truncate">{selectedRepo ? selectedRepo.name : 'No repo selected'}</p>
                </div>
                <button
                  type="button"
                  onClick={onDisconnectGitHub}
                  className="px-2 py-1 rounded text-[11px] text-slate-400 hover:text-white hover:bg-slate-800 shrink-0 cursor-pointer"
                >
                  Unlink
                </button>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-800/90 bg-[#0B0F17]/95 backdrop-blur-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {!isFriendOnlyMode && (
              <button
                type="button"
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 rounded-lg hover:bg-slate-800/70 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}

            {isFriendOnlyMode ? (
              <div className="flex items-center gap-2.5 text-sm min-w-0">
                <svg viewBox="0 0 24 24" className="w-5 h-5 text-emerald-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2L3 7v10l9 5 9-5V7l-9-5z" />
                  <path d="M12 22V12" />
                  <path d="M12 12L3 7" />
                  <path d="M12 12l9-5" />
                </svg>
                <span className="font-bold text-white whitespace-nowrap">MineHost</span>
                <span className="text-slate-600" aria-hidden="true">/</span>
                <span className="font-medium text-emerald-300 truncate">Friend Portal</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="lg:hidden font-bold text-white truncate">MineHost</span>
                <span className="hidden lg:inline text-slate-500 whitespace-nowrap shrink-0">MineHost GitHub</span>
                <span className="hidden sm:inline text-slate-600" aria-hidden="true">/</span>
                <span className="hidden sm:inline font-medium text-slate-100 truncate">{SECTION_TITLES[activeSection]}</span>
                {selectedRepo && (
                  <>
                    <span className="hidden md:inline text-slate-600" aria-hidden="true">/</span>
                    <span className="hidden md:inline font-mono text-xs text-slate-400 truncate max-w-[200px]">
                      {selectedRepo.fullName}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {!isFriendOnlyMode && onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label={
                  pendingFriendPings > 0
                    ? `${pendingFriendPings} pending friend notifications`
                    : 'Open friend notifications and access requests'
                }
                className={`relative min-h-[40px] min-w-[40px] px-2.5 rounded-lg border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  pendingFriendPings > 0
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                    : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                }`}
              >
                <Bell className="w-4 h-4 shrink-0" />
                {pendingFriendPings > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-bold flex items-center justify-center">
                    {pendingFriendPings}
                  </span>
                )}
              </button>
            )}

            <PWAInstallButton variant="header" />

            {isFriendOnlyMode ? (
              <span
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                  serverStatus === 'online'
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : serverStatus === 'starting'
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                    : 'bg-slate-800/80 border-slate-700 text-slate-400'
                }`}
              >
                {serverStatus === 'online' ? 'Server Online' : serverStatus === 'starting' ? 'Starting...' : 'Server Offline'}
              </span>
            ) : connected && selectedRepo ? (
              <button
                type="button"
                onClick={onQuickDeploy}
                disabled={deploying}
                className="min-h-[40px] px-3.5 sm:px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <UploadCloud className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{deploying ? 'Committing...' : 'Commit Server Files'}</span>
                <span className="sm:hidden">{deploying ? 'Saving...' : 'Commit'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectGitHub}
                disabled={connectingOAuth}
                className="min-h-[40px] px-3.5 sm:px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-60 text-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Github className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{connectingOAuth ? 'Linking...' : 'Link Server Host'}</span>
                <span className="sm:hidden">{connectingOAuth ? '...' : 'Host'}</span>
              </button>
            )}
          </div>
        </header>

        {/* Mobile Drawer Navigation — Admin only */}
        {!isFriendOnlyMode && mobileMenuOpen && (
          <div className="lg:hidden border-b border-slate-800 bg-[#0E131D] px-4 py-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  className={`w-full min-h-[44px] px-3 rounded-lg text-sm font-medium flex items-center gap-2.5 cursor-pointer ${
                    active ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.id === 'friends' && pendingFriendPings > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[11px] font-bold">
                      {pendingFriendPings}
                    </span>
                  )}
                </button>
              );
            })}
            {connected && user && (
              <div className="pt-2 mt-2 border-t border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-300">Signed in as @{user.login}</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onDisconnectGitHub();
                  }}
                  className="min-h-[40px] px-3 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Disconnect
                </button>
              </div>
            )}
          </div>
        )}

        <main
          className={`flex-1 w-full max-w-[1200px] mx-auto px-4 pt-6 sm:px-6 lg:px-8 lg:py-6 ${
            isFriendOnlyMode ? 'pb-10' : 'pb-24'
          }`}
        >
          {children}
        </main>

        {/* Mobile Bottom Tab Bar — Admin only */}
        {!isFriendOnlyMode && (
          <nav
            aria-label="Mobile quick navigation"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-800/90 bg-[#0E131D]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
          >
            <div className="grid grid-cols-5 h-16">
              {(
                [
                  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
                  { id: 'performance', label: 'Lag Fix', icon: Gauge },
                  { id: 'friends', label: 'Friends', icon: Users },
                  { id: 'config', label: 'Config', icon: Sliders },
                  { id: 'logs', label: 'Logs', icon: Terminal },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectNav(tab.id)}
                    className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                    {tab.id === 'friends' && pendingFriendPings > 0 && (
                      <span className="absolute top-2 right-3 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center justify-center">
                        {pendingFriendPings}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
