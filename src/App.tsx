/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  LayoutDashboard,
  Users,
  Swords,
  Wallet,
  LogOut,
  Menu,
  X,
  Sliders,
} from 'lucide-react';
import { AdminDashboardStats, AuthSession, Match, WithdrawalRequest } from './types';
import { AdminLogin } from './components/AdminLogin';
import { AdminDashboardView } from './components/AdminDashboardView';
import { PlayerManagementView } from './components/PlayerManagementView';
import { MatchManagementView } from './components/MatchManagementView';
import { WithdrawalManagementView } from './components/WithdrawalManagementView';
import { UserAppControlsView } from './components/UserAppControlsView';

type AdminTab = 'dashboard' | 'players' | 'matches' | 'withdrawals' | 'controls';

export default function App() {
  const [adminSession, setAdminSession] = useState<AuthSession | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Dashboard state
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [recentMatches, setRecentMatches] = useState<Match[]>([]);
  const [pendingWithdrawals, setPendingWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const clearAdminSession = useCallback(() => {
    setAdminSession(null);
  }, []);

  const hasLoadedDashboardRef = React.useRef(false);

  const fetchDashboardData = useCallback(async () => {
    if (!adminSession || adminSession.user.role !== 'admin') return;
    setDashboardError(null);
    if (!hasLoadedDashboardRef.current) {
      setLoadingDashboard(true);
    }
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${adminSession.token}` },
      });
      if (res.status === 401 || res.status === 403) {
        clearAdminSession();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        hasLoadedDashboardRef.current = true;
        setStats(data.stats);
        setRecentMatches(data.recentMatches || []);
        setPendingWithdrawals(data.pendingWithdrawals || []);
      } else {
        const data = await res.json().catch(() => ({}));
        setDashboardError(data?.error || 'Failed to load dashboard overview.');
      }
    } catch {
      setDashboardError('Network error while loading dashboard overview.');
    } finally {
      setLoadingDashboard(false);
    }
  }, [adminSession, clearAdminSession]);

  useEffect(() => {
    if (adminSession && adminSession.user.role === 'admin' && activeTab === 'dashboard') {
      fetchDashboardData();
    }
  }, [adminSession, activeTab, fetchDashboardData]);

  const handleAdminLogout = useCallback(async () => {
    if (adminSession?.token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminSession.token}` },
        });
      } catch {
        // Ignore network failure during logout cleanup
      }
    }
    clearAdminSession();
    hasLoadedDashboardRef.current = false;
    setStats(null);
    setRecentMatches([]);
    setPendingWithdrawals([]);
    setDashboardError(null);
    setActiveTab('dashboard');
    setMobileSidebarOpen(false);
  }, [adminSession, clearAdminSession]);

  // Admin Login Gate (strictly enforces role === 'admin')
  if (!adminSession || adminSession.user.role !== 'admin') {
    return (
      <AdminLogin
        onAdminAuthenticated={(session) => {
          setAdminSession(session);
          setActiveTab('dashboard');
        }}
      />
    );
  }

  const navItems: {
    id: AdminTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
    { id: 'players', label: 'Player Management', shortLabel: 'Players', icon: Users },
    { id: 'matches', label: 'Match Management', shortLabel: 'Matches', icon: Swords },
    { id: 'withdrawals', label: 'Payouts & Deposits', shortLabel: 'Wallet', icon: Wallet },
    { id: 'controls', label: 'User App Controls', shortLabel: 'Controls', icon: Sliders },
  ];

  const activeTitle =
    activeTab === 'dashboard'
      ? 'Overview'
      : activeTab === 'players'
      ? 'Player Management'
      : activeTab === 'matches'
      ? 'Match Management'
      : activeTab === 'withdrawals'
      ? 'Payouts & Deposits'
      : 'User App Controls';

  const walletBadgeCount =
    (stats?.pendingWithdrawalsCount || 0) + (stats?.pendingDepositsCount || 0);

  return (
    <div className="h-[100dvh] w-full bg-[#060911] text-slate-100 flex overflow-hidden">
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Responsive Sidebar Drawer */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-[#0b101d] border-r border-slate-800/80 flex flex-col justify-between transition-transform duration-200 ease-out pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] overflow-y-auto shrink-0 ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          {/* Sidebar Brand Header */}
          <div className="h-14 lg:h-16 px-4 sm:px-5 border-b border-slate-800/80 flex items-center justify-between">
            <div className="flex items-center gap-2.5 whitespace-nowrap">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-cyan-400" />
              </div>
              <span className="text-base font-bold tracking-tight text-white">SkillBattle</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-white rounded-lg cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Menu */}
          <nav className="p-3.5 space-y-1.5" aria-label="Sidebar navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-cyan-500/12 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  {item.id === 'withdrawals' && walletBadgeCount > 0 && (
                    <span className="text-xs font-mono tabular-nums text-amber-400">
                      {walletBadgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Admin Session Profile & Logout */}
        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="px-2">
            <div className="text-xs font-semibold text-white truncate">{adminSession.user.name}</div>
            <div className="text-xs text-slate-400 truncate mt-0.5">{adminSession.user.email}</div>
          </div>

          <button
            type="button"
            onClick={handleAdminLogout}
            className="w-full min-h-[42px] flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-red-200 bg-red-950/50 hover:bg-red-900/60 border border-red-800/60 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Viewport Shell */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Header */}
        <header className="shrink-0 z-30 bg-[#0b101d]/95 backdrop-blur-md border-b border-slate-800/80 pt-[env(safe-area-inset-top)]">
          <div className="h-14 lg:h-16 px-3.5 sm:px-6 flex items-center justify-between gap-2.5 sm:gap-4">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden min-w-[42px] min-h-[42px] -ml-1.5 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800/60 rounded-lg transition-colors cursor-pointer shrink-0"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-sm text-slate-400 hidden md:inline whitespace-nowrap">SkillBattle</span>
                <span className="text-slate-600 hidden md:inline">/</span>
                <h1 className="text-sm sm:text-base font-bold text-white truncate">{activeTitle}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleAdminLogout}
                className="min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-200 bg-red-950/50 hover:bg-red-900/60 border border-red-800/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Main Content */}
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain">
          <div className="w-full px-3.5 py-4 sm:px-6 sm:py-6 pb-8 space-y-5 max-w-[1440px]">
            {activeTab === 'dashboard' && (
              <AdminDashboardView
                stats={stats}
                recentMatches={recentMatches}
                pendingWithdrawals={pendingWithdrawals}
                loading={loadingDashboard}
                error={dashboardError}
                onRetry={fetchDashboardData}
                onNavigate={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'players' && (
              <PlayerManagementView
                token={adminSession.token}
                onDataChanged={fetchDashboardData}
                onSessionExpired={handleAdminLogout}
              />
            )}

            {activeTab === 'matches' && (
              <MatchManagementView
                token={adminSession.token}
                onDataChanged={fetchDashboardData}
                onSessionExpired={handleAdminLogout}
              />
            )}

            {activeTab === 'withdrawals' && (
              <WithdrawalManagementView
                token={adminSession.token}
                onDataChanged={fetchDashboardData}
                onSessionExpired={handleAdminLogout}
              />
            )}

            {activeTab === 'controls' && (
              <UserAppControlsView
                token={adminSession.token}
                onDataChanged={fetchDashboardData}
                onSessionExpired={handleAdminLogout}
              />
            )}
          </div>
        </main>

        {/* Pinned Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile bottom navigation"
          className="lg:hidden shrink-0 z-30 bg-[#0b101d]/98 backdrop-blur-md border-t border-slate-800/90 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 items-stretch px-1.5 py-1 gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative min-h-[54px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer px-1 border ${
                    isActive
                      ? 'bg-cyan-500/12 text-cyan-400 border-cyan-500/25'
                      : 'text-slate-400 hover:text-slate-200 border-transparent'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5 shrink-0" />
                    {item.id === 'withdrawals' && walletBadgeCount > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 text-[10px] font-mono font-bold text-amber-400 tabular-nums">
                        {walletBadgeCount}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
                    {item.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
