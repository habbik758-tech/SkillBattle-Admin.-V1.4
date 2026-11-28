import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Eye,
  Ban,
  CheckCircle2,
  X,
  Wallet,
  Trophy,
  Crosshair,
  Gamepad2,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  UserPlus,
} from 'lucide-react';
import { Player, PlayerDetails, PlayerStatus } from '../types';

interface PlayerManagementViewProps {
  token: string;
  onDataChanged: () => void;
  onSessionExpired?: () => void;
}

export const PlayerManagementView: React.FC<PlayerManagementViewProps> = ({
  token,
  onDataChanged,
  onSessionExpired,
}) => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PlayerStatus>('all');
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [walletAdjustAmount, setWalletAdjustAmount] = useState('');
  const [walletAdjustBucket, setWalletAdjustBucket] = useState<'wallet' | 'winning'>('wallet');
  const [adjustingWallet, setAdjustingWallet] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [matchHistoryOpen, setMatchHistoryOpen] = useState(false);
  const [withdrawalHistoryOpen, setWithdrawalHistoryOpen] = useState(false);
  const [addPlayerOpen, setAddPlayerOpen] = useState(false);
  const [addPlayerError, setAddPlayerError] = useState<string | null>(null);
  const [creatingPlayer, setCreatingPlayer] = useState(false);
  const [newPlayerForm, setNewPlayerForm] = useState({
    name: '',
    email: '',
    gameId: '',
    gameUid: '',
    walletBalance: '0',
    password: '',
  });

  const fetchPlayers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const res = await fetch(`/api/admin/players?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setPlayers(data.players || []);
      } else {
        const data = await res.json().catch(() => ({}));
        setFeedback({ type: 'error', text: data?.error || 'Failed to load players.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error while loading players.' });
    } finally {
      setLoading(false);
    }
  }, [token, searchQuery, statusFilter, onSessionExpired]);

  useEffect(() => {
    fetchPlayers();
  }, [fetchPlayers]);

  const handleViewDetails = async (playerId: string) => {
    setMatchHistoryOpen(false);
    setWithdrawalHistoryOpen(false);
    setModalError(null);
    setLoadingDetails(true);
    try {
      const res = await fetch(`/api/admin/players/${playerId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setSelectedPlayer(data.player);
      } else {
        const data = await res.json().catch(() => ({}));
        setFeedback({ type: 'error', text: data?.error || 'Could not load player details.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error while loading player details.' });
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleToggleBlock = async (player: Player) => {
    const nextStatus: PlayerStatus = player.status === 'active' ? 'blocked' : 'active';
    setUpdatingId(player.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/players/${player.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPlayers((prev) => prev.map((p) => (p.id === player.id ? data.player : p)));
        if (selectedPlayer && selectedPlayer.id === player.id) {
          setSelectedPlayer({ ...selectedPlayer, status: data.player.status });
        }
        setFeedback({
          type: 'success',
          text: `Player ${player.name} (${player.uid}) is now ${nextStatus === 'blocked' ? 'Blocked' : 'Active'}.`,
        });
        onDataChanged();
      } else {
        const msg = data?.error || 'Could not update player status.';
        if (selectedPlayer && selectedPlayer.id === player.id) {
          setModalError(msg);
        } else {
          setFeedback({ type: 'error', text: msg });
        }
      }
    } catch {
      const msg = 'Network error while updating player status.';
      if (selectedPlayer && selectedPlayer.id === player.id) {
        setModalError(msg);
      } else {
        setFeedback({ type: 'error', text: msg });
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleWalletAdjust = async (action: 'credit' | 'debit') => {
    if (!selectedPlayer) return;
    const amount = Math.round(Number(walletAdjustAmount) || 0);
    if (amount <= 0) {
      setModalError('Please enter a valid positive ₹ amount to adjust wallet.');
      return;
    }
    setAdjustingWallet(true);
    setModalError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/players/${selectedPlayer.id}/wallet`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action, amount, bucket: walletAdjustBucket }),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPlayers((prev) => prev.map((p) => (p.id === selectedPlayer.id ? data.player : p)));
        setSelectedPlayer({
          ...selectedPlayer,
          walletBalance: data.player.walletBalance,
          winningBalance: data.player.winningBalance,
        });
        setWalletAdjustAmount('');
        const bucketLabel = walletAdjustBucket === 'winning' ? 'winning balance' : 'wallet';
        setFeedback({
          type: 'success',
          text: `${action === 'credit' ? 'Credited' : 'Deducted'} ₹${amount.toLocaleString('en-IN')} ${
            action === 'credit' ? 'to' : 'from'
          } ${selectedPlayer.name}'s ${bucketLabel}.`,
        });
        onDataChanged();
      } else {
        setModalError(data?.error || 'Failed to adjust player balance.');
      }
    } catch {
      setModalError('Network error while adjusting player balance.');
    } finally {
      setAdjustingWallet(false);
    }
  };

  const handleCreatePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingPlayer(true);
    setAddPlayerError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/players', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newPlayerForm.name.trim(),
          email: newPlayerForm.email.trim(),
          gameId: newPlayerForm.gameId.trim(),
          gameUid: newPlayerForm.gameUid.trim(),
          walletBalance: Math.max(0, Math.round(Number(newPlayerForm.walletBalance) || 0)),
          password: newPlayerForm.password,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.player) {
        setPlayers((prev) => [data.player, ...prev]);
        setAddPlayerOpen(false);
        setNewPlayerForm({
          name: '',
          email: '',
          gameId: '',
          gameUid: '',
          walletBalance: '0',
          password: '',
        });
        setFeedback({
          type: 'success',
          text: `Added player ${data.player.name} (${data.player.uid}).`,
        });
        onDataChanged();
      } else {
        setAddPlayerError(data?.error || 'Could not create player.');
      }
    } catch {
      setAddPlayerError('Network error while creating player.');
    } finally {
      setCreatingPlayer(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar: Search by Name or UID + Status Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0f1624] border border-slate-800 rounded-xl p-3.5 sm:p-4">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by user name, UID (SB-104821), game name, or game UID..."
            className="w-full min-h-[44px] pl-10 pr-9 py-2 text-sm bg-[#090d16] border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Interactive Filter Segmented Control */}
          <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-[#090d16] border border-slate-800 rounded-xl flex-1 sm:flex-initial">
            {(['all', 'active', 'blocked'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {st === 'all' ? 'All Players' : st === 'active' ? 'Active' : 'Blocked'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setAddPlayerError(null);
              setAddPlayerOpen(true);
            }}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Player</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
            feedback.type === 'error'
              ? 'bg-red-950/60 border-red-800/70 text-red-200'
              : 'bg-emerald-950/60 border-emerald-800/70 text-emerald-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 opacity-80 hover:opacity-100 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Touch Cards (visible on smartphone / small screens) */}
      <div className="md:hidden space-y-3">
        {loading ? (
          [1, 2, 3, 4].map((n) => (
            <div key={n} className="h-36 bg-[#0f1624] border border-slate-800 rounded-xl p-4 animate-pulse" />
          ))
        ) : players.length === 0 ? (
          <div className="bg-[#0f1624] border border-slate-800 rounded-xl py-10 px-4 text-center text-sm text-slate-400">
            No players match your search query or filter.
          </div>
        ) : (
          players.map((player) => (
            <div
              key={player.id}
              className="bg-[#0f1624] border border-slate-800 rounded-xl p-4 space-y-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white text-sm truncate">{player.name}</span>
                    <span className="font-mono text-xs text-emerald-400 shrink-0">{player.uid}</span>
                  </div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    Game Name: <span className="text-slate-200">{player.gameId}</span> · Game UID:{' '}
                    <span className="font-mono text-slate-300">{player.gameUid || player.uid}</span>
                  </div>
                </div>

                <div className="shrink-0 text-xs">
                  {player.status === 'active' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Active</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-red-400 font-medium">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Blocked</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 py-2.5 px-3 bg-[#090d16] border border-slate-800/80 rounded-lg text-xs">
                <div>
                  <div className="text-slate-400 text-[11px]">Wallet / Win</div>
                  <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                    ₹{player.walletBalance.toLocaleString('en-IN')}
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-emerald-400">
                    Win ₹{(player.winningBalance ?? 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 text-[11px]">Matches</div>
                  <div className="font-mono tabular-nums text-slate-200 mt-0.5">
                    {player.matchesPlayed} played
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 text-[11px]">Wins</div>
                  <div className="font-mono tabular-nums text-emerald-400 font-medium mt-0.5">
                    {player.matchesWon} won
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleViewDetails(player.id)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  <span>View Details</span>
                </button>
                <button
                  type="button"
                  disabled={updatingId === player.id}
                  onClick={() => handleToggleBlock(player)}
                  className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                    player.status === 'active'
                      ? 'text-red-300 bg-red-950/40 hover:bg-red-900/50 border-red-800/60'
                      : 'text-emerald-300 bg-emerald-950/40 hover:bg-emerald-900/50 border-emerald-800/60'
                  }`}
                >
                  {player.status === 'active' ? (
                    <>
                      <Ban className="w-4 h-4" />
                      <span>Block Player</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Unblock</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Players Data Grid */}
      <div className="hidden md:block bg-[#0f1624] border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3.5 px-5 font-medium">Player UID</th>
                <th className="py-3.5 px-4 font-medium">User Name &amp; Game Name / UID</th>
                <th className="py-3.5 px-4 font-medium text-right">Matches / Wins</th>
                <th className="py-3.5 px-4 font-medium text-right">Wallet Balance</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
                <th className="py-3.5 px-5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {loading ? (
                [1, 2, 3, 4, 5].map((n) => (
                  <tr key={n}>
                    <td colSpan={6} className="py-4 px-5">
                      <div className="h-5 bg-slate-800/60 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : players.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                    No players match your search query or filter.
                  </td>
                </tr>
              ) : (
                players.map((player) => (
                  <tr key={player.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-5 font-mono text-xs font-medium text-emerald-400 whitespace-nowrap">
                      {player.uid}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-white">{player.name}</div>
                      <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <span>
                          Game Name: <span className="text-slate-300">{player.gameId}</span>
                        </span>
                        <span>·</span>
                        <span className="font-mono">Game UID: {player.gameUid || player.uid}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-300">
                      <span>{player.matchesPlayed} played</span>
                      <span className="text-slate-500"> · </span>
                      <span className="text-emerald-400">{player.matchesWon} won</span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      <div className="font-semibold text-white">
                        ₹{player.walletBalance.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-emerald-400">
                        Win: ₹{(player.winningBalance ?? 0).toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      {player.status === 'active' ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Active</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-red-400 font-medium">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Blocked</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleViewDetails(player.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Details</span>
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === player.id}
                          onClick={() => handleToggleBlock(player)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                            player.status === 'active'
                              ? 'text-red-300 bg-red-950/40 hover:bg-red-900/50 border-red-800/60'
                              : 'text-emerald-300 bg-emerald-950/40 hover:bg-emerald-900/50 border-emerald-800/60'
                          }`}
                        >
                          {player.status === 'active' ? (
                            <>
                              <Ban className="w-3.5 h-3.5" />
                              <span>Block</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Unblock</span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Player Details Bottom Sheet / Modal */}
      {(selectedPlayer || loadingDetails) && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-2xl bg-[#0f1624] border-t sm:border border-slate-800 rounded-t-2xl sm:rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
            {loadingDetails || !selectedPlayer ? (
              <div className="p-8 text-center text-sm text-slate-400">Loading player details...</div>
            ) : (
              <>
                {/* Mobile Drag Handle */}
                <div className="sm:hidden w-10 h-1 bg-slate-700 rounded-full mx-auto mt-2.5" />

                {/* Header */}
                <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-white truncate">{selectedPlayer.name}</h3>
                      <span className="text-xs font-mono text-emerald-400 shrink-0">{selectedPlayer.uid}</span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      Game Name: <span className="text-slate-200">{selectedPlayer.gameId}</span> · Game UID:{' '}
                      <span className="font-mono text-slate-300">{selectedPlayer.gameUid || selectedPlayer.uid}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPlayer(null)}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-white rounded-lg shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Body */}
                <div className="p-4 sm:p-6 space-y-5 overflow-y-auto">
                  {modalError && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-red-950/60 border border-red-800/70 flex items-center justify-between gap-2 text-xs text-red-200">
                      <span>{modalError}</span>
                      <button
                        type="button"
                        onClick={() => setModalError(null)}
                        className="p-1 opacity-80 hover:opacity-100 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {/* Metrics strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                    <div className="p-3 bg-[#090d16] border border-slate-800 rounded-xl">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Wallet (Play)</span>
                        <Wallet className="w-3.5 h-3.5 text-cyan-400" />
                      </div>
                      <div className="text-base sm:text-lg font-bold text-white font-mono tabular-nums mt-1">
                        ₹{selectedPlayer.walletBalance.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Non-withdrawable</div>
                    </div>

                    <div className="p-3 bg-[#090d16] border border-slate-800 rounded-xl">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Winning (Withdraw)</span>
                        <Trophy className="w-3.5 h-3.5 text-amber-400" />
                      </div>
                      <div className="text-base sm:text-lg font-bold text-emerald-400 font-mono tabular-nums mt-1">
                        ₹{(selectedPlayer.winningBalance ?? 0).toLocaleString('en-IN')}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Lifetime: ₹{selectedPlayer.totalWinnings.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div className="p-3 bg-[#090d16] border border-slate-800 rounded-xl">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Matches/Wins</span>
                        <Gamepad2 className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                      <div className="text-base sm:text-lg font-bold text-white font-mono tabular-nums mt-1">
                        {selectedPlayer.matchesPlayed} / {selectedPlayer.matchesWon}
                      </div>
                    </div>

                    <div className="p-3 bg-[#090d16] border border-slate-800 rounded-xl">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Total Kills</span>
                        <Crosshair className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                      <div className="text-base sm:text-lg font-bold text-white font-mono tabular-nums mt-1">
                        {selectedPlayer.totalKills}
                      </div>
                    </div>
                  </div>

                  {/* Account Status Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#090d16] border border-slate-800 rounded-xl">
                    <div>
                      <div className="text-xs text-slate-400">Account Access Status</div>
                      <div className="text-xs sm:text-sm font-semibold mt-0.5">
                        {selectedPlayer.status === 'active' ? (
                          <span className="text-emerald-400">Active — Allowed to join matches and withdraw</span>
                        ) : (
                          <span className="text-red-400">Blocked — Suspended from matches and withdrawals</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={updatingId === selectedPlayer.id}
                      onClick={() => handleToggleBlock(selectedPlayer)}
                      className={`min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedPlayer.status === 'active'
                          ? 'text-red-200 bg-red-950/60 hover:bg-red-900/70 border-red-800'
                          : 'text-emerald-200 bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-800'
                      }`}
                    >
                      {selectedPlayer.status === 'active' ? 'Block Player Account' : 'Unblock Player Account'}
                    </button>
                  </div>

                  {/* Admin Manual Wallet Adjustment */}
                  <div className="flex flex-col gap-3 p-4 bg-[#090d16] border border-slate-800 rounded-xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs text-slate-400">Admin Balance Control</div>
                        <div className="text-xs text-slate-300 mt-0.5">
                          Only Winning Money is withdrawable; Wallet Money is for match entry only.
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1 p-1 bg-[#0f1624] border border-slate-800 rounded-lg shrink-0 self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={() => setWalletAdjustBucket('wallet')}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer transition-colors ${
                            walletAdjustBucket === 'wallet'
                              ? 'bg-slate-800 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Wallet (Play)
                        </button>
                        <button
                          type="button"
                          onClick={() => setWalletAdjustBucket('winning')}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer transition-colors ${
                            walletAdjustBucket === 'winning'
                              ? 'bg-emerald-600/25 text-emerald-300'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Winning (Withdraw)
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={walletAdjustAmount}
                        onChange={(e) => setWalletAdjustAmount(e.target.value)}
                        placeholder="Amount ₹"
                        className="w-28 min-h-[40px] px-3 py-1.5 text-xs font-mono bg-[#0f1624] border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={adjustingWallet}
                        onClick={() => handleWalletAdjust('credit')}
                        className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-emerald-200 bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-800 rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        + Add ₹
                      </button>
                      <button
                        type="button"
                        disabled={adjustingWallet}
                        onClick={() => handleWalletAdjust('debit')}
                        className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-amber-200 bg-amber-950/50 hover:bg-amber-900/60 border border-amber-800 rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        - Deduct ₹
                      </button>
                    </div>
                  </div>

                  {/* Joined Matches History (Collapsible) */}
                  <div className="bg-[#090d16] border border-slate-800 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setMatchHistoryOpen((prev) => !prev)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-900/50 transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-slate-200">
                        Match Participation History
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-400 shrink-0">
                        <span>{matchHistoryOpen ? 'Hide' : 'View'}</span>
                        {matchHistoryOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>
                    {matchHistoryOpen && (
                      <div className="border-t border-slate-800">
                        {selectedPlayer.joinedMatches.length === 0 ? (
                          <div className="p-3.5 text-xs text-slate-500">
                            This player has not joined any matches yet.
                          </div>
                        ) : (
                          <div className="overflow-x-auto max-h-56 overflow-y-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-[#0d1526] border-b border-slate-800 text-slate-400">
                                  <th className="py-2 px-3.5 font-medium">Match</th>
                                  <th className="py-2 px-3 font-medium">Status</th>
                                  <th className="py-2 px-3 font-medium text-right">Kills</th>
                                  <th className="py-2 px-3 font-medium text-right">Rank</th>
                                  <th className="py-2 px-3.5 font-medium text-right">Prize</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/60">
                                {selectedPlayer.joinedMatches.map((m) => (
                                  <tr key={m.matchId}>
                                    <td className="py-2 px-3.5 text-slate-200">
                                      <span className="font-mono text-slate-400 mr-1.5">{m.matchCode}</span>
                                      <span>{m.title}</span>
                                    </td>
                                    <td className="py-2 px-3 capitalize text-slate-300">{m.status}</td>
                                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-300">
                                      {m.kills}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-300">
                                      {m.rank ? `#${m.rank}` : '—'}
                                    </td>
                                    <td className="py-2 px-3.5 text-right font-mono tabular-nums text-emerald-400 font-medium">
                                      ₹{m.prizeWon.toLocaleString('en-IN')}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Withdrawal Requests History (Collapsible) */}
                  <div className="bg-[#090d16] border border-slate-800 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setWithdrawalHistoryOpen((prev) => !prev)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-900/50 transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-slate-200">
                        Withdrawal History
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-400 shrink-0">
                        <span>{withdrawalHistoryOpen ? 'Hide' : 'View'}</span>
                        {withdrawalHistoryOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>
                    {withdrawalHistoryOpen && (
                      <div className="border-t border-slate-800">
                        {selectedPlayer.withdrawals.length === 0 ? (
                          <div className="p-3.5 text-xs text-slate-500">
                            No withdrawal requests submitted by this player.
                          </div>
                        ) : (
                          <div className="overflow-x-auto max-h-56 overflow-y-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-[#0d1526] border-b border-slate-800 text-slate-400">
                                  <th className="py-2 px-3.5 font-medium">Code</th>
                                  <th className="py-2 px-3 font-medium">Destination</th>
                                  <th className="py-2 px-3 font-medium">Status</th>
                                  <th className="py-2 px-3.5 font-medium text-right">Amount</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/60">
                                {selectedPlayer.withdrawals.map((w) => (
                                  <tr key={w.id}>
                                    <td className="py-2 px-3.5 font-mono text-slate-300">{w.code}</td>
                                    <td className="py-2 px-3 text-slate-300">
                                      {w.method} · <span className="font-mono text-slate-400">{w.destination}</span>
                                    </td>
                                    <td className="py-2 px-3 capitalize">
                                      {w.status === 'approved' && (
                                        <span className="text-emerald-400 font-medium">Approved</span>
                                      )}
                                      {w.status === 'pending' && (
                                        <span className="text-amber-400 font-medium">Pending</span>
                                      )}
                                      {w.status === 'rejected' && (
                                        <span className="text-red-400 font-medium">Rejected</span>
                                      )}
                                    </td>
                                    <td className="py-2 px-3.5 text-right font-mono tabular-nums font-medium text-white">
                                      ₹{w.amount.toLocaleString('en-IN')}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {/* Add Player Modal */}
      {addPlayerOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-md bg-[#0c1322] border-t sm:border border-slate-800 rounded-t-2xl sm:rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm sm:text-base font-bold text-white">Add New Player</h3>
              <button
                type="button"
                onClick={() => setAddPlayerOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePlayer} className="p-5 space-y-3.5">
              {addPlayerError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-950/60 border border-red-800/70 flex items-center justify-between gap-2 text-xs text-red-200">
                  <span>{addPlayerError}</span>
                  <button
                    type="button"
                    onClick={() => setAddPlayerError(null)}
                    className="p-1 opacity-80 hover:opacity-100 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newPlayerForm.name}
                  onChange={(e) => setNewPlayerForm({ ...newPlayerForm, name: e.target.value })}
                  placeholder="Player full name"
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-[#060911] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={newPlayerForm.email}
                  onChange={(e) => setNewPlayerForm({ ...newPlayerForm, email: e.target.value })}
                  placeholder="player@example.com"
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-[#060911] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">In-Game Name</label>
                  <input
                    type="text"
                    required
                    value={newPlayerForm.gameId}
                    onChange={(e) => setNewPlayerForm({ ...newPlayerForm, gameId: e.target.value })}
                    placeholder="IGN"
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-[#060911] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Game UID</label>
                  <input
                    type="text"
                    value={newPlayerForm.gameUid}
                    onChange={(e) => setNewPlayerForm({ ...newPlayerForm, gameUid: e.target.value })}
                    placeholder="Optional"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-[#060911] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Starter Wallet (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={newPlayerForm.walletBalance}
                    onChange={(e) => setNewPlayerForm({ ...newPlayerForm, walletBalance: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-[#060911] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPlayerForm.password}
                    onChange={(e) => setNewPlayerForm({ ...newPlayerForm, password: e.target.value })}
                    placeholder="Min 6 chars"
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-[#060911] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddPlayerOpen(false)}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingPlayer}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 rounded-xl cursor-pointer"
                >
                  {creatingPlayer ? 'Creating...' : 'Create Player'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
