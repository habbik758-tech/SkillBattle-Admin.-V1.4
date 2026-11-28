import React, { useState } from 'react';
import {
  Users,
  Trophy,
  Swords,
  Wallet,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Plus,
  Sliders,
  CreditCard,
} from 'lucide-react';
import { AdminDashboardStats, Match, WithdrawalRequest } from '../types';

interface AdminDashboardViewProps {
  stats: AdminDashboardStats | null;
  recentMatches: Match[];
  pendingWithdrawals: WithdrawalRequest[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onNavigate: (tab: 'players' | 'matches' | 'withdrawals' | 'controls') => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  stats,
  recentMatches,
  pendingWithdrawals,
  loading,
  error,
  onRetry,
  onNavigate,
}) => {
  const [showAllMatches, setShowAllMatches] = useState(false);
  const [showAllWithdrawals, setShowAllWithdrawals] = useState(false);

  if (error && !stats) {
    return (
      <div className="bg-[#0c1322] border border-red-800/60 rounded-xl p-6 text-center space-y-3">
        <AlertTriangle className="w-6 h-6 text-red-400 mx-auto" />
        <div className="text-sm font-semibold text-white">Unable to Load Dashboard</div>
        <p className="text-xs text-slate-400">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded-xl transition-colors cursor-pointer"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (loading || !stats) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-[#0c1322] border border-slate-800/90 rounded-xl p-4 animate-pulse" />
          ))}
        </div>
        <div className="h-20 bg-[#0c1322] border border-slate-800/90 rounded-xl p-4 animate-pulse" />
        <div className="h-64 bg-[#0c1322] border border-slate-800/90 rounded-xl p-5 animate-pulse" />
      </div>
    );
  }

  const isBrandNewWorkspace = stats.totalPlayers === 0 && stats.totalMatches === 0;
  const activeUpcomingMatches = recentMatches.filter(
    (m) => m.status === 'active' || m.status === 'upcoming'
  );
  const visibleMatches = showAllMatches ? activeUpcomingMatches : activeUpcomingMatches.slice(0, 2);
  const visibleWithdrawals = showAllWithdrawals
    ? pendingWithdrawals
    : pendingWithdrawals.slice(0, 2);

  return (
    <div className="space-y-5">
      {/* Fresh Start Quick Actions (shown when database is clean) */}
      {isBrandNewWorkspace && (
        <section
          aria-label="Quick setup guide"
          className="bg-[#0c1322] border border-cyan-500/30 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white">
              Fresh Console Ready
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Your SkillBattle workspace starts completely clean. Configure UPI payments, add your first tournament match, or register players.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('matches')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Match</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('players')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 text-cyan-400" />
              <span>Add Player</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('withdrawals')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
              <span>UPI Settings</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('controls')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5 text-slate-300" />
              <span>App Controls</span>
            </button>
          </div>
        </section>
      )}

      {/* Core 4 Statistics Cards */}
      <section aria-label="Core dashboard metrics">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* 1. Total Players */}
          <button
            type="button"
            onClick={() => onNavigate('players')}
            className="text-left bg-[#0c1322] hover:bg-[#101a2e] border border-slate-800/90 hover:border-cyan-500/40 rounded-xl p-3.5 sm:p-5 flex flex-col justify-between transition-colors duration-150 cursor-pointer min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400 truncate">Total Players</span>
              <span className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 text-cyan-400" />
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <div className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums tracking-tight">
                {stats.totalPlayers.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400 truncate">
                <span className="text-emerald-400">{stats.activePlayers} active</span>
                <span aria-hidden="true">·</span>
                <span>{stats.blockedPlayers} blocked</span>
              </div>
            </div>
          </button>

          {/* 2. Total Matches */}
          <button
            type="button"
            onClick={() => onNavigate('matches')}
            className="text-left bg-[#0c1322] hover:bg-[#101a2e] border border-slate-800/90 hover:border-cyan-500/40 rounded-xl p-3.5 sm:p-5 flex flex-col justify-between transition-colors duration-150 cursor-pointer min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400 truncate">Total Matches</span>
              <span className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4 text-cyan-400" />
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <div className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums tracking-tight">
                {stats.totalMatches.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400 truncate">
                <span>{stats.upcomingMatches} upcoming</span>
                <span aria-hidden="true">·</span>
                <span>{stats.completedMatches} done</span>
              </div>
            </div>
          </button>

          {/* 3. Active Matches */}
          <button
            type="button"
            onClick={() => onNavigate('matches')}
            className="text-left bg-[#0c1322] hover:bg-[#101a2e] border border-slate-800/90 hover:border-emerald-500/40 rounded-xl p-3.5 sm:p-5 flex flex-col justify-between transition-colors duration-150 cursor-pointer min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400 truncate">Active Matches</span>
              <span className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
                <Swords className="w-4 h-4 text-emerald-400" />
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <div className="text-xl sm:text-2xl font-bold text-emerald-400 font-mono tabular-nums tracking-tight">
                {stats.activeMatches.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400 truncate">
                <span>Live tournament lobbies</span>
              </div>
            </div>
          </button>

          {/* 4. Wallet Balance */}
          <button
            type="button"
            onClick={() => onNavigate('withdrawals')}
            className="text-left bg-[#0c1322] hover:bg-[#101a2e] border border-slate-800/90 hover:border-cyan-500/40 rounded-xl p-3.5 sm:p-5 flex flex-col justify-between transition-colors duration-150 cursor-pointer min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400 truncate">Wallet Balance</span>
              <span className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4 text-emerald-400" />
              </span>
            </div>
            <div className="mt-3 min-w-0">
              <div className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums tracking-tight truncate">
                ₹{stats.totalWalletBalance.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400 truncate">
                <span>{stats.pendingWithdrawalsCount} payouts</span>
                <span aria-hidden="true">·</span>
                <span>{stats.pendingDepositsCount ?? 0} deposits</span>
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Operational Status Card */}
      <section aria-label="Operations summary" className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('controls')}
          className="text-left bg-[#0c1322] hover:bg-[#101a2e] border border-slate-800/90 hover:border-cyan-500/35 rounded-xl p-4 flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer min-w-0"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-400">User App Status</div>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  stats.maintenanceMode ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
              <span
                className={`text-sm font-bold truncate ${
                  stats.maintenanceMode ? 'text-amber-300' : 'text-emerald-400'
                }`}
              >
                {stats.maintenanceMode ? 'Maintenance ON' : 'Live & Open'}
              </span>
            </div>
          </div>
          <span
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              stats.maintenanceMode
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
            }`}
          >
            {stats.maintenanceMode ? (
              <AlertTriangle className="w-4 h-4" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('withdrawals')}
          className="text-left bg-[#0c1322] hover:bg-[#101a2e] border border-slate-800/90 hover:border-cyan-500/35 rounded-xl p-4 flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer min-w-0"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-400">Review Queue</div>
            <div className="mt-1.5 flex items-center gap-2 text-xs sm:text-sm font-semibold text-white truncate">
              <span className="font-mono text-cyan-400">{stats.pendingDepositsCount ?? 0}</span>
              <span className="text-slate-400 font-normal">deposits</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono text-amber-400">{stats.pendingWithdrawalsCount}</span>
              <span className="text-slate-400 font-normal">withdrawals</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono text-emerald-400">{stats.openTicketsCount ?? 0}</span>
              <span className="text-slate-400 font-normal">tickets</span>
            </div>
          </div>
          <span className="w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 flex items-center justify-center shrink-0">
            <ArrowUpRight className="w-4 h-4" />
          </span>
        </button>
      </section>

      {/* Operational Lists */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5">
        {/* Active & Upcoming Matches */}
        <section className="bg-[#0c1322] border border-slate-800/90 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-800/80 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white truncate">Active &amp; Upcoming Matches</h2>
              <p className="text-xs text-slate-400 mt-0.5 truncate">Live tournament lobbies and player slots</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('matches')}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-500/25 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Manage All</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile & Small Tablet Cards */}
          <div className="md:hidden divide-y divide-slate-800/70">
            {visibleMatches.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-slate-500">
                No active or upcoming matches yet.
              </div>
            ) : (
              visibleMatches.map((m) => {
                const statusColor =
                  m.status === 'active'
                    ? 'text-emerald-400'
                    : m.status === 'upcoming'
                    ? 'text-cyan-400'
                    : m.status === 'cancelled'
                    ? 'text-red-400'
                    : 'text-slate-400';

                return (
                  <div key={m.id} className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{m.title}</div>
                        <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="font-mono text-cyan-400">{m.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{m.game}</span>
                        </div>
                      </div>
                      <span className={`text-xs font-semibold capitalize shrink-0 ${statusColor}`}>
                        {m.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums min-w-0">
                        <span className="text-emerald-400 font-semibold">
                          Prize ₹{m.prizePool.toLocaleString('en-IN')}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-slate-300">
                          {m.participants.length}/{m.maxPlayers} slots
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('matches')}
                        className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/25 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>Manage</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                  <th className="py-3 px-5 font-medium">Match</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Prize</th>
                  <th className="py-3 px-4 font-medium text-right">Slots</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-sm">
                {visibleMatches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      No active or upcoming matches yet.
                    </td>
                  </tr>
                ) : (
                  visibleMatches.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-100">{m.title}</div>
                        <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-cyan-400">{m.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{m.game}</span>
                          <span aria-hidden="true">·</span>
                          <span>{m.format}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {m.status === 'active' && (
                          <span className="text-emerald-400 font-semibold">Active</span>
                        )}
                        {m.status === 'upcoming' && (
                          <span className="text-cyan-400 font-semibold">Upcoming</span>
                        )}
                        {m.status === 'completed' && (
                          <span className="text-slate-400 font-semibold">Completed</span>
                        )}
                        {m.status === 'cancelled' && (
                          <span className="text-red-400 font-semibold">Cancelled</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-emerald-400 font-semibold">
                        ₹{m.prizePool.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-300">
                        {m.participants.length}/{m.maxPlayers}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => onNavigate('matches')}
                          className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/25 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {activeUpcomingMatches.length > 2 && (
            <div className="px-4 py-2.5 border-t border-slate-800/80 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setShowAllMatches((prev) => !prev)}
                className="text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                {showAllMatches
                  ? 'Show less'
                  : `Show ${activeUpcomingMatches.length - 2} more`}
              </button>
            </div>
          )}
        </section>

        {/* Pending Withdrawal Requests */}
        <section className="bg-[#0c1322] border border-slate-800/90 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-800/80 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white truncate">Pending Withdrawal Requests</h2>
              <p className="text-xs text-slate-400 mt-0.5 truncate">Awaiting administrator review and payout</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('withdrawals')}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-500/25 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Review</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile Card Rows */}
          <div className="md:hidden divide-y divide-slate-800/70">
            {visibleWithdrawals.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-slate-500">
                <div className="flex flex-col items-center gap-1.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  <span>No pending withdrawal requests.</span>
                </div>
              </div>
            ) : (
              visibleWithdrawals.map((w) => (
                <div key={w.id} className="p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{w.playerName}</div>
                    <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                      <span className="font-mono text-cyan-400">{w.playerUid}</span>
                      <span aria-hidden="true">·</span>
                      <span>{w.method}</span>
                    </div>
                    <div className="text-xs text-slate-500 font-mono truncate mt-0.5">
                      {w.destination}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums font-semibold text-amber-400 text-sm">
                      ₹{w.amount.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center justify-end gap-1 mt-0.5">
                      <Clock className="w-3 h-3 text-amber-400" />
                      <span>Pending</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                  <th className="py-3 px-5 font-medium">Player</th>
                  <th className="py-3 px-4 font-medium">Method &amp; Destination</th>
                  <th className="py-3 px-5 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-sm">
                {visibleWithdrawals.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-xs text-slate-500">
                      <div className="flex flex-col items-center gap-1.5">
                        <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                        <span>No pending withdrawal requests.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  visibleWithdrawals.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-200">{w.playerName}</div>
                        <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-cyan-400">{w.playerUid}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{w.code}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs text-slate-300">{w.method}</div>
                        <div className="text-xs text-slate-400 font-mono truncate max-w-[180px]">
                          {w.destination}
                        </div>
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="font-mono tabular-nums font-semibold text-amber-400">
                          ₹{w.amount.toLocaleString('en-IN')}
                        </div>
                        <div className="text-xs text-slate-400 flex items-center justify-end gap-1 mt-0.5">
                          <Clock className="w-3 h-3 text-amber-400" />
                          <span>Pending</span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {pendingWithdrawals.length > 2 && (
            <div className="px-4 py-2.5 border-t border-slate-800/80 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setShowAllWithdrawals((prev) => !prev)}
                className="text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                {showAllWithdrawals
                  ? 'Show less'
                  : `Show ${pendingWithdrawals.length - 2} more`}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
