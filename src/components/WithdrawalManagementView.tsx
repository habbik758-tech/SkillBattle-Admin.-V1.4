import React, { useState, useEffect, useCallback, useMemo } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  CreditCard,
  Eye,
  ImagePlus,
  Link2,
  Loader2,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  DepositRequest,
  DepositStatus,
  PaymentSettings,
  WithdrawalRequest,
  WithdrawalStatus,
} from '../types';

interface WithdrawalManagementViewProps {
  token: string;
  onDataChanged: () => void;
  onSessionExpired?: () => void;
}

interface DepositStats {
  totalRequests: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  totalCoinsCredited: number;
}

function isSafeQrPreviewUrl(raw?: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const DEFAULT_PAYMENT_FORM: PaymentSettings = {
  upiEnabled: true,
  upiId: 'merchant@upi',
  merchantName: 'SkillBattle UPI',
  qrImageDataUrl: '',
  pageTitle: 'Add Coins via UPI',
  pageSubtitle: 'Scan QR or pay via any UPI app for fast coin verification',
  paymentInstructions:
    '1. Scan the QR code or copy the UPI ID above.\n2. Pay the exact INR amount shown using PhonePe, Google Pay, Paytm, or BHIM.\n3. Copy your 12-digit UTR / Transaction Reference ID and submit below.',
  confirmationInstructions:
    'Enter your 12-digit UTR / Transaction ID carefully. Coins are credited to your wallet after verification.',
  supportContact: 'support@skillbattle.app',
  minAddCoins: 100,
  maxAddCoins: 50000,
  coinsPerRupee: 10,
  showQrCode: true,
  showPayNowButton: true,
  showDownloadQrButton: true,
};

export const WithdrawalManagementView: React.FC<WithdrawalManagementViewProps> = ({
  token,
  onDataChanged,
  onSessionExpired,
}) => {
  const [section, setSection] = useState<'withdrawals' | 'deposits' | 'payment-settings'>('withdrawals');
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [deposits, setDeposits] = useState<DepositRequest[]>([]);
  const [depositStats, setDepositStats] = useState<DepositStats>({
    totalRequests: 0,
    pendingCount: 0,
    approvedCount: 0,
    rejectedCount: 0,
    totalCoinsCredited: 0,
  });
  const [autoVerifyDeposits, setAutoVerifyDeposits] = useState(false);
  const [togglingAutoVerify, setTogglingAutoVerify] = useState(false);
  const [runningAutoVerify, setRunningAutoVerify] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | WithdrawalStatus>('all');
  const [depositFilter, setDepositFilter] = useState<'all' | DepositStatus>('all');
  const [depositSearch, setDepositSearch] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});
  const [screenshotModalUrl, setScreenshotModalUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);

  // Payment Settings state
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_FORM);
  const [savingPaymentSettings, setSavingPaymentSettings] = useState(false);
  const [dynamicPreviewQr, setDynamicPreviewQr] = useState<string>('');
  const [paymentConfigExpanded, setPaymentConfigExpanded] = useState(false);

  // Winning Withdrawal Limit state
  const [withdrawalLimits, setWithdrawalLimits] = useState({ min: 20, max: 10000 });
  const [limitInputs, setLimitInputs] = useState({ min: '20', max: '10000' });
  const [limitEditorOpen, setLimitEditorOpen] = useState(false);
  const [savingLimits, setSavingLimits] = useState(false);

  const fetchWalletData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const depParams = new URLSearchParams();
      if (depositFilter !== 'all') depParams.set('status', depositFilter);
      if (depositSearch.trim()) depParams.set('search', depositSearch.trim());

      const [wdRes, depRes, psRes, settingsRes] = await Promise.all([
        fetch(`/api/admin/withdrawals?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`/api/admin/deposits?${depParams.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/admin/payment-settings', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/admin/settings', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if ([wdRes, depRes, psRes, settingsRes].some((r) => r.status === 401 || r.status === 403)) {
        onSessionExpired?.();
        return;
      }

      if (!wdRes.ok || !depRes.ok || !psRes.ok || !settingsRes.ok) {
        setErrorFeedback('Failed to load some wallet or payment records.');
      }

      if (wdRes.ok) {
        const data = await wdRes.json();
        setWithdrawals(data.withdrawals || []);
      }
      if (depRes.ok) {
        const data = await depRes.json();
        setDeposits(data.deposits || []);
        if (data.stats) {
          setDepositStats(data.stats);
        }
        if (typeof data.autoVerifyDeposits === 'boolean') {
          setAutoVerifyDeposits(data.autoVerifyDeposits);
        }
        if (data.autoVerifySummary && data.autoVerifySummary.processed > 0) {
          onDataChanged();
        }
      }
      if (psRes.ok) {
        const data = await psRes.json();
        if (data.paymentSettings) {
          setPaymentSettings({
            ...DEFAULT_PAYMENT_FORM,
            ...data.paymentSettings,
            qrImageDataUrl: data.paymentSettings.qrImageDataUrl || '',
          });
        }
      }
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        if (data.settings) {
          const min = Math.max(1, Number(data.settings.minWithdrawal) || 20);
          const max = Math.max(min, Number(data.settings.maxWithdrawal ?? 10000) || 10000);
          setWithdrawalLimits({ min, max });
          setLimitInputs({ min: String(min), max: String(max) });
        }
      }
    } catch {
      setErrorFeedback('Network error while loading wallet & payout records.');
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, depositFilter, depositSearch, onDataChanged, onSessionExpired]);

  useEffect(() => {
    fetchWalletData();
  }, [fetchWalletData]);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => {
      setFeedback(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [feedback]);

  // Generate dynamic UPI QR preview whenever UPI ID or merchant name changes and no static QR is uploaded
  const sampleDynamicUri = useMemo(() => {
    const rate = Math.max(1, Number(paymentSettings.coinsPerRupee) || 10);
    const minC = Math.max(1, Number(paymentSettings.minAddCoins) || 100);
    const sampleInr = (minC / rate).toFixed(2);
    const p = new URLSearchParams({
      pa: paymentSettings.upiId || 'upi@bank',
      pn: paymentSettings.merchantName || 'SkillBattle',
      am: sampleInr,
      cu: 'INR',
    });
    return `upi://pay?${p.toString()}`;
  }, [paymentSettings.upiId, paymentSettings.merchantName, paymentSettings.coinsPerRupee, paymentSettings.minAddCoins]);

  useEffect(() => {
    if (paymentSettings.qrImageDataUrl) {
      setDynamicPreviewQr('');
      return;
    }
    let mounted = true;
    QRCode.toDataURL(sampleDynamicUri, { width: 280, margin: 2 })
      .then((url) => {
        if (mounted) setDynamicPreviewQr(url);
      })
      .catch(() => {
        if (mounted) setDynamicPreviewQr('');
      });
    return () => {
      mounted = false;
    };
  }, [sampleDynamicUri, paymentSettings.qrImageDataUrl]);

  const handleDecision = async (item: WithdrawalRequest, status: 'approved' | 'rejected') => {
    setProcessingId(item.id);
    setFeedback(null);
    setErrorFeedback(null);

    try {
      const res = await fetch(`/api/admin/withdrawals/${item.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
          adminNote:
            status === 'approved'
              ? 'Payout verified and approved by Admin'
              : 'Request rejected by Admin; funds refunded to player wallet',
        }),
      });

      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setWithdrawals((prev) => prev.map((w) => (w.id === item.id ? data.withdrawal : w)));
        setFeedback(
          status === 'approved'
            ? `Withdrawal ${item.code} (₹${item.amount.toLocaleString('en-IN')}) for ${item.playerName} marked as Approved.`
            : `Withdrawal ${item.code} rejected. ₹${item.amount.toLocaleString('en-IN')} has been refunded to ${item.playerName}'s winning balance.`
        );
        onDataChanged();
      } else {
        setErrorFeedback(data.error || 'Failed to update withdrawal request.');
      }
    } catch {
      setErrorFeedback('Network error while processing withdrawal request.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleDepositDecision = async (
    item: DepositRequest,
    status: 'SUCCESS' | 'REJECTED',
    customReason?: string
  ) => {
    setProcessingId(item.id);
    setFeedback(null);
    setErrorFeedback(null);
    try {
      const res = await fetch(`/api/admin/deposits/${item.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
          rejectionReason: status === 'REJECTED' ? customReason?.trim() : undefined,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRejectingId(null);
        await fetchWalletData();
        const creditedCoins = data.deposit?.coinsCredited || item.coinAmount || item.amount;
        setFeedback(
          status === 'SUCCESS'
            ? `Deposit ${item.code} approved! ${creditedCoins.toLocaleString('en-IN')} Coins credited to ${item.playerName}.`
            : `Deposit ${item.code} (UTR ${item.utrRef}) rejected.`
        );
        onDataChanged();
      } else {
        setErrorFeedback(data.error || 'Unable to process deposit request.');
      }
    } catch {
      setErrorFeedback('Network error while processing deposit request.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleToggleAutoVerify = async () => {
    setTogglingAutoVerify(true);
    setFeedback(null);
    setErrorFeedback(null);
    try {
      const nextEnabled = !autoVerifyDeposits;
      const res = await fetch('/api/admin/deposits/auto-verify-config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setAutoVerifyDeposits(Boolean(data.autoVerifyDeposits));
        await fetchWalletData();
        if (nextEnabled && data.summary?.processed > 0) {
          setFeedback(
            `Automatic UTR verification enabled (${data.summary.approvedCount} approved & credited, ${data.summary.rejectedCount} rejected).`
          );
          onDataChanged();
        } else {
          setFeedback(
            nextEnabled
              ? 'Automatic UTR verification is now ON.'
              : 'Automatic UTR verification turned OFF (manual Admin review mode).'
          );
        }
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorFeedback(data?.error || 'Could not update Auto-Verify setting.');
      }
    } catch {
      setErrorFeedback('Network error while updating Auto-Verify setting.');
    } finally {
      setTogglingAutoVerify(false);
    }
  };

  const handleRunAutoVerify = async () => {
    setRunningAutoVerify(true);
    setFeedback(null);
    setErrorFeedback(null);
    try {
      const res = await fetch('/api/admin/deposits/auto-verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        await fetchWalletData();
        if (data.processed > 0) {
          setFeedback(
            `Auto-verification complete: ${data.approvedCount} approved & credited, ${data.rejectedCount} rejected.`
          );
          onDataChanged();
        } else {
          setFeedback('All UTR deposits are already verified.');
        }
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorFeedback(data?.error || 'Could not run auto-verification.');
      }
    } catch {
      setErrorFeedback('Network error while running auto-verification.');
    } finally {
      setRunningAutoVerify(false);
    }
  };

  const handleQrFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setErrorFeedback('Invalid QR image format. Please upload JPG, PNG, or WEBP.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setErrorFeedback('QR image must be under 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        setPaymentSettings((prev) => ({
          ...prev,
          qrImageDataUrl: dataUrl,
        }));
        setFeedback('QR image loaded into preview. Click "Save Payment Settings" to publish.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSavePaymentSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingPaymentSettings(true);
    setFeedback(null);
    setErrorFeedback(null);
    try {
      const res = await fetch('/api/admin/payment-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...paymentSettings,
          qrImageDataUrl: paymentSettings.qrImageDataUrl || '',
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setErrorFeedback(data.error || 'Failed to save payment settings.');
        return;
      }
      if (data.paymentSettings) {
        setPaymentSettings({
          ...DEFAULT_PAYMENT_FORM,
          ...data.paymentSettings,
          qrImageDataUrl: data.paymentSettings.qrImageDataUrl || '',
        });
      }
      setFeedback('Wallet QR Payment Settings saved and applied immediately!');
      onDataChanged();
    } catch {
      setErrorFeedback('Network error while saving payment settings.');
    } finally {
      setSavingPaymentSettings(false);
    }
  };

  const pendingTotal = withdrawals
    .filter((w) => w.status === 'pending')
    .reduce((acc, w) => acc + w.amount, 0);

  return (
    <div className="space-y-5">
      {/* Horizontal Slider Switcher: Payouts | Deposits | Payment Settings (right of Deposits) */}
      <div className="bg-[#0f1624] border border-slate-800 rounded-xl p-2">
        <div className="flex items-center gap-1.5 p-1 bg-[#090d16] border border-slate-800 rounded-xl overflow-x-auto">
          <button
            type="button"
            onClick={() => setSection('withdrawals')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'withdrawals'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ArrowUpRight className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Payouts (Withdrawals)</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('deposits')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'deposits'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ArrowDownLeft className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>Deposits (UTR Verification)</span>
            {depositStats.pendingCount > 0 && (
              <span className="font-mono tabular-nums text-[11px] font-bold text-amber-400">
                ({depositStats.pendingCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSection('payment-settings')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'payment-settings'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <QrCode className="w-4 h-4 text-purple-400 shrink-0" />
            <span>Payment Settings</span>
            <span
              className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                paymentSettings.upiEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-red-500/20 text-red-300'
              }`}
            >
              {paymentSettings.upiEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      {/* Feedback & Error Alerts */}
      {feedback && (
        <div className="px-4 py-3 rounded-xl bg-emerald-950/60 border border-emerald-800/70 flex items-center justify-between gap-2 text-xs text-emerald-200">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 text-emerald-400 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorFeedback && (
        <div className="px-4 py-3 rounded-xl bg-red-950/60 border border-red-800/70 flex items-center justify-between gap-2 text-xs text-red-200">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorFeedback(null)}
            className="p-1 text-red-400 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SECTION 1: PAYOUTS (WITHDRAWALS) */}
      {section === 'withdrawals' && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0f1624] border border-slate-800 rounded-xl p-3.5 sm:p-4">
            <div className="flex items-center gap-1 p-1 bg-[#090d16] border border-slate-800 rounded-xl overflow-x-auto">
              {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st === 'all' ? 'All' : st}
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-400 flex items-center justify-between sm:justify-end gap-2 px-1 whitespace-nowrap shrink-0">
              <span>Pending Payout Queue:</span>
              <span className="font-mono tabular-nums font-semibold text-amber-400">
                ₹{pendingTotal.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Compact Winning Withdrawal Limit Bar */}
          <div className="bg-[#0f1624] border border-slate-800 rounded-xl px-3.5 py-2.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-300">
                <span className="text-slate-400">Winning Money Limit:</span>
                <span className="font-mono font-semibold text-emerald-400">
                  ₹{withdrawalLimits.min.toLocaleString('en-IN')} – ₹{withdrawalLimits.max.toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] text-slate-500">(Wallet Money non-withdrawable)</span>
              </div>
              <button
                type="button"
                onClick={() => setLimitEditorOpen((prev) => !prev)}
                className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer shrink-0"
              >
                {limitEditorOpen ? 'Close' : 'Edit Limit'}
              </button>
            </div>

            {limitEditorOpen && (
              <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-end gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Min (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={limitInputs.min}
                    onChange={(e) => setLimitInputs((prev) => ({ ...prev, min: e.target.value }))}
                    className="w-28 min-h-[38px] px-3 py-1.5 text-xs font-mono bg-[#090d16] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Max (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={limitInputs.max}
                    onChange={(e) => setLimitInputs((prev) => ({ ...prev, max: e.target.value }))}
                    className="w-32 min-h-[38px] px-3 py-1.5 text-xs font-mono bg-[#090d16] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingLimits}
                  onClick={async () => {
                    const min = Math.max(1, Math.floor(Number(limitInputs.min) || 1));
                    const max = Math.max(min, Math.floor(Number(limitInputs.max) || min));
                    setSavingLimits(true);
                    setErrorFeedback(null);
                    try {
                      const res = await fetch('/api/admin/settings', {
                        method: 'PUT',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify({ minWithdrawal: min, maxWithdrawal: max }),
                      });
                      if (res.status === 401 || res.status === 403) {
                        onSessionExpired?.();
                        return;
                      }
                      const data = await res.json().catch(() => ({}));
                      if (res.ok && data.settings) {
                        const savedMin = Math.max(1, Number(data.settings.minWithdrawal) || min);
                        const savedMax = Math.max(savedMin, Number(data.settings.maxWithdrawal ?? max) || max);
                        setWithdrawalLimits({ min: savedMin, max: savedMax });
                        setLimitInputs({ min: String(savedMin), max: String(savedMax) });
                        setLimitEditorOpen(false);
                        setFeedback(`Winning withdrawal limit updated (₹${savedMin} – ₹${savedMax}).`);
                      } else {
                        setErrorFeedback(data?.error || 'Could not save withdrawal limit.');
                      }
                    } catch {
                      setErrorFeedback('Network error while saving withdrawal limit.');
                    } finally {
                      setSavingLimits(false);
                    }
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingLimits ? 'Saving...' : 'Save Limit'}
                </button>
              </div>
            )}
          </div>

          {/* Mobile Touch Cards */}
          <div className="md:hidden space-y-3">
            {loading ? (
              [1, 2, 3].map((n) => (
                <div key={n} className="h-36 bg-[#0f1624] border border-slate-800 rounded-xl p-4 animate-pulse" />
              ))
            ) : withdrawals.length === 0 ? (
              <div className="bg-[#0f1624] border border-slate-800 rounded-xl py-10 px-4 text-center text-sm text-slate-400">
                No withdrawal requests found for this filter.
              </div>
            ) : (
              withdrawals.map((w) => (
                <div
                  key={w.id}
                  className="bg-[#0f1624] border border-slate-800 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white text-sm truncate">{w.playerName}</span>
                        <span className="font-mono text-xs text-emerald-400 shrink-0">{w.playerUid}</span>
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono">{w.code}</span>
                        <span>·</span>
                        <span>
                          {new Date(w.requestedAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono tabular-nums font-bold text-base text-white">
                        ₹{w.amount.toLocaleString('en-IN')}
                      </div>
                      <div className="text-xs mt-0.5">
                        {w.status === 'pending' && (
                          <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                            <Clock className="w-3 h-3" />
                            <span>Pending</span>
                          </span>
                        )}
                        {w.status === 'approved' && (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Approved</span>
                          </span>
                        )}
                        {w.status === 'rejected' && (
                          <span className="inline-flex items-center gap-1 text-red-400 font-medium">
                            <XCircle className="w-3 h-3" />
                            <span>Rejected</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 bg-[#090d16] border border-slate-800/80 rounded-lg text-xs">
                    <div className="text-slate-400">
                      Method: <span className="text-slate-200 font-medium">{w.method}</span>
                    </div>
                    <div className="font-mono text-slate-300 mt-0.5 break-all">{w.destination}</div>
                    {w.adminNote && <div className="text-slate-500 mt-1">{w.adminNote}</div>}
                  </div>

                  {w.status === 'pending' && (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={processingId === w.id}
                        onClick={() => handleDecision(w, 'approved')}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-200 bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-800 rounded-xl transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Approve Payout</span>
                      </button>
                      <button
                        type="button"
                        disabled={processingId === w.id}
                        onClick={() => handleDecision(w, 'rejected')}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-200 bg-red-950/60 hover:bg-red-900/70 border border-red-800 rounded-xl transition-colors cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Reject &amp; Refund</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Desktop Withdrawals Table */}
          <div className="hidden md:block bg-[#0f1624] border border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400">
                    <th className="py-3.5 px-5 font-medium">Request ID</th>
                    <th className="py-3.5 px-4 font-medium">Player</th>
                    <th className="py-3.5 px-4 font-medium">Payout Destination</th>
                    <th className="py-3.5 px-4 font-medium text-right">Amount</th>
                    <th className="py-3.5 px-4 font-medium">Status</th>
                    <th className="py-3.5 px-5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-sm">
                  {loading ? (
                    [1, 2, 3, 4].map((n) => (
                      <tr key={n}>
                        <td colSpan={6} className="py-4 px-5">
                          <div className="h-5 bg-slate-800/60 rounded animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : withdrawals.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                        No withdrawal requests found for this status filter.
                      </td>
                    </tr>
                  ) : (
                    withdrawals.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="font-mono text-xs font-medium text-slate-200">{w.code}</div>
                          <div className="font-mono text-xs text-slate-500 mt-0.5">
                            {new Date(w.requestedAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-white">{w.playerName}</div>
                          <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono text-emerald-400">{w.playerUid}</span>
                            <span>·</span>
                            <span>{w.playerEmail}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-xs font-medium text-slate-300">{w.method}</div>
                          <div className="text-xs font-mono text-slate-400 mt-0.5">{w.destination}</div>
                          {w.adminNote && (
                            <div className="text-xs text-slate-500 mt-1">{w.adminNote}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-white">
                          ₹{w.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          {w.status === 'pending' && (
                            <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Pending</span>
                            </span>
                          )}
                          {w.status === 'approved' && (
                            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approved</span>
                            </span>
                          )}
                          {w.status === 'rejected' && (
                            <span className="inline-flex items-center gap-1.5 text-red-400 font-medium">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rejected</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          {w.status === 'pending' ? (
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={processingId === w.id}
                                onClick={() => handleDecision(w, 'approved')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-200 bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={processingId === w.id}
                                onClick={() => handleDecision(w, 'rejected')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-200 bg-red-950/60 hover:bg-red-900/70 border border-red-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-500 font-mono">
                              {w.processedAt
                                ? new Date(w.processedAt).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                  })
                                : 'Processed'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* SECTION 2: DEPOSITS (UTR VERIFICATION & PAYMENT REQUESTS DASHBOARD) */}
      {section === 'deposits' && (
        <div className="space-y-4">
          {/* Compact Total Coins Credited Summary */}
          <div className="bg-[#0f1624] border border-cyan-500/30 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-cyan-300">Total Coins Credited</span>
            <div className="text-base font-mono font-bold text-cyan-300 tabular-nums flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{depositStats.totalCoinsCredited.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Automatic UTR Verification Control Bar */}
          <div className="bg-[#0f1624] border border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <ShieldCheck
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  autoVerifyDeposits ? 'text-emerald-400' : 'text-slate-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-white flex flex-wrap items-center gap-2">
                  <span>Payment Verification Mode</span>
                  <span
                    className={`text-[11px] font-mono px-2 py-0.5 rounded ${
                      autoVerifyDeposits
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-cyan-500/15 text-cyan-300'
                    }`}
                  >
                    {autoVerifyDeposits ? 'AUTO ON' : 'MANUAL ADMIN REVIEW'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Coins are only credited after Admin approval (or enable Auto-Verify for unique 12-digit UTRs). Duplicate UTRs are blocked.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={runningAutoVerify}
                onClick={handleRunAutoVerify}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${runningAutoVerify ? 'animate-spin' : ''}`} />
                <span>{runningAutoVerify ? 'Verifying...' : 'Verify Pending Now'}</span>
              </button>
              <button
                type="button"
                disabled={togglingAutoVerify}
                onClick={handleToggleAutoVerify}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                  autoVerifyDeposits
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 hover:bg-emerald-500/30'
                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {autoVerifyDeposits ? 'Auto: ON' : 'Auto: OFF'}
              </button>
            </div>
          </div>

          {/* Filter Slider & Search Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#0f1624] border border-slate-800 rounded-xl p-3.5 sm:p-4">
            <div className="flex items-center gap-1 p-1 bg-[#090d16] border border-slate-800 rounded-xl overflow-x-auto">
              {(['all', 'PENDING', 'SUCCESS', 'REJECTED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setDepositFilter(st)}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    depositFilter === st
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st === 'all' ? 'All' : st === 'PENDING' ? 'Pending' : st === 'SUCCESS' ? 'Approved' : 'Rejected'}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={depositSearch}
                onChange={(e) => setDepositSearch(e.target.value)}
                placeholder="Search username or UTR / Txn ID..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              {depositSearch && (
                <button
                  type="button"
                  onClick={() => setDepositSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Payment Requests List */}
          <div className="space-y-3">
            {loading ? (
              [1, 2, 3].map((n) => (
                <div key={n} className="h-28 bg-[#0f1624] border border-slate-800 rounded-xl p-4 animate-pulse" />
              ))
            ) : deposits.length === 0 ? (
              <div className="bg-[#0f1624] border border-slate-800 rounded-xl py-10 px-4 text-center text-sm text-slate-400">
                No payment requests match the current filter or search.
              </div>
            ) : (
              deposits.map((d) => {
                const requestedCoins = d.coinAmount || d.amount;
                const isRejectOpen = rejectingId === d.id;
                return (
                  <div
                    key={d.id}
                    className="bg-[#0f1624] border border-slate-800 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-white text-sm">{d.playerName}</span>
                          <span className="font-mono text-xs text-emerald-400">{d.playerUid}</span>
                          <span className="font-mono text-xs text-slate-500">{d.code}</span>
                          <span className="text-[11px] text-slate-500">
                            {new Date(d.requestedAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        <div className="text-xs text-slate-300 font-mono flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>
                            Txn / UTR: <span className="text-amber-300 font-semibold">{d.utrRef}</span>
                          </span>
                          <span className="text-slate-500">·</span>
                          <span>{d.method}</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-amber-300 inline-flex items-center gap-1">
                            <Coins className="w-3.5 h-3.5" />
                            <span>{requestedCoins.toLocaleString('en-IN')} Coins</span>
                          </span>
                        </div>

                        {d.rejectionReason && d.status === 'REJECTED' && (
                          <div className="text-xs text-red-300 bg-red-950/40 border border-red-900/50 rounded-lg px-2.5 py-1.5">
                            Rejection Reason: {d.rejectionReason}
                          </div>
                        )}
                        {d.adminNote && d.status !== 'REJECTED' && (
                          <div className="text-xs text-slate-400">{d.adminNote}</div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 shrink-0">
                        {d.screenshotDataUrl && (
                          <button
                            type="button"
                            onClick={() => setScreenshotModalUrl(d.screenshotDataUrl!)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#090d16] border border-slate-700 hover:border-cyan-400/70 text-xs text-cyan-300 cursor-pointer"
                          >
                            <img
                              src={d.screenshotDataUrl}
                              alt="Payment screenshot"
                              className="w-6 h-6 rounded object-cover"
                            />
                            <Eye className="w-3.5 h-3.5" />
                            <span>Proof</span>
                          </button>
                        )}

                        <div className="text-right">
                          <div className="font-mono tabular-nums font-bold text-base text-white">
                            ₹{d.amount.toLocaleString('en-IN')}
                          </div>
                          <div className="text-xs">
                            {d.status === 'PENDING' && <span className="text-amber-400 font-medium">Pending</span>}
                            {d.status === 'SUCCESS' && (
                              <span className="text-emerald-400 font-medium">
                                Approved (+{(d.coinsCredited || requestedCoins).toLocaleString('en-IN')} Coins)
                              </span>
                            )}
                            {d.status === 'REJECTED' && <span className="text-red-400 font-medium">Rejected</span>}
                          </div>
                        </div>

                        {d.status === 'PENDING' && !isRejectOpen && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={processingId === d.id}
                              onClick={() => handleDepositDecision(d, 'SUCCESS')}
                              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-200 bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-800 rounded-xl cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Approve &amp; Credit</span>
                            </button>
                            <button
                              type="button"
                              disabled={processingId === d.id}
                              onClick={() => setRejectingId(d.id)}
                              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-200 bg-red-950/60 hover:bg-red-900/70 border border-red-800 rounded-xl cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>Reject</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Inline Rejection Reason Input */}
                    {d.status === 'PENDING' && isRejectOpen && (
                      <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={rejectionReasons[d.id] || ''}
                          onChange={(e) =>
                            setRejectionReasons((prev) => ({ ...prev, [d.id]: e.target.value }))
                          }
                          placeholder="Enter rejection reason (e.g., UTR not found in bank statement)"
                          className="flex-1 px-3 py-2 rounded-xl bg-[#090d16] border border-red-800/60 text-xs text-white focus:outline-none focus:border-red-500"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={processingId === d.id}
                            onClick={() =>
                              handleDepositDecision(d, 'REJECTED', rejectionReasons[d.id])
                            }
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                          >
                            Confirm Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectingId(null)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: PAYMENT SETTINGS (RIGHT OF DEPOSITS IN SLIDER) */}
      {section === 'payment-settings' && (
        <form onSubmit={handleSavePaymentSettings} className="space-y-4">
          {/* Toggle Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                key: 'upiEnabled' as const,
                label: 'Enable UPI Payments',
                desc: 'Allow users to Add Coins via UPI & QR',
              },
              {
                key: 'showQrCode' as const,
                label: 'QR Code Visibility',
                desc: 'Show QR code on payment screen',
              },
              {
                key: 'showPayNowButton' as const,
                label: 'Pay Now Button',
                desc: 'Show Pay in UPI App button',
              },
              {
                key: 'showDownloadQrButton' as const,
                label: 'Download QR Button',
                desc: 'Allow users to save QR image',
              },
            ].map((item) => {
              const active = Boolean(paymentSettings[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setPaymentSettings((prev) => ({
                      ...prev,
                      [item.key]: !prev[item.key],
                    }))
                  }
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                    active
                      ? 'bg-emerald-950/25 border-emerald-500/40'
                      : 'bg-[#0f1624] border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">{item.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
                      active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {active ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Column: QR Code Management */}
            <div className="lg:col-span-5 bg-[#0f1624] border border-slate-800 rounded-xl p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-cyan-400" />
                    <span>QR Code Management</span>
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Paste QR URL or upload JPG, PNG, or WEBP. Displayed without distortion.
                  </p>
                </div>
                {paymentSettings.qrImageDataUrl && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/20 text-purple-300">
                    CUSTOM QR
                  </span>
                )}
              </div>

              {/* Exact Un-distorted QR Preview */}
              <div className="bg-[#090d16] border border-slate-800 rounded-xl p-4 flex flex-col items-center justify-center space-y-3">
                <div className="w-52 h-52 bg-white rounded-xl p-2.5 flex items-center justify-center border border-slate-300 overflow-hidden">
                  {isSafeQrPreviewUrl(paymentSettings.qrImageDataUrl) ? (
                    <img
                      src={paymentSettings.qrImageDataUrl}
                      alt="Uploaded Merchant QR"
                      className="w-full h-full object-contain"
                    />
                  ) : dynamicPreviewQr ? (
                    <img
                      src={dynamicPreviewQr}
                      alt="Dynamic UPI QR Preview"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="text-xs text-slate-500 text-center">No QR Preview</div>
                  )}
                </div>

                <div className="text-[11px] text-slate-400 text-center flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>
                    {paymentSettings.qrImageDataUrl
                      ? 'Showing custom QR (exact original aspect ratio)'
                      : 'No static QR set — dynamic UPI QR auto-generates with user amount'}
                  </span>
                </div>
              </div>

              {/* QR URL Input */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  QR Image URL
                </label>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={
                      paymentSettings.qrImageDataUrl?.startsWith('data:')
                        ? ''
                        : paymentSettings.qrImageDataUrl || ''
                    }
                    onChange={(e) =>
                      setPaymentSettings((prev) => ({
                        ...prev,
                        qrImageDataUrl: e.target.value,
                      }))
                    }
                    placeholder={
                      paymentSettings.qrImageDataUrl?.startsWith('data:')
                        ? 'Uploaded QR image active (or paste https:// QR URL)'
                        : 'https://example.com/my-upi-qr.png'
                    }
                    className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-[#090d16] border border-slate-800 text-xs font-mono text-cyan-300 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  {paymentSettings.qrImageDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setPaymentSettings((prev) => ({
                          ...prev,
                          qrImageDataUrl: '',
                        }))
                      }
                      aria-label="Clear QR URL"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  {paymentSettings.qrImageDataUrl ? (
                    <>
                      <Upload className="w-4 h-4 text-cyan-400" />
                      <span>Replace QR Image</span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="w-4 h-4 text-cyan-400" />
                      <span>Upload QR Image</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleQrFileUpload}
                    className="hidden"
                  />
                </label>

                {paymentSettings.qrImageDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setPaymentSettings((prev) => ({
                        ...prev,
                        qrImageDataUrl: '',
                      }))
                    }
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-800 text-xs font-semibold text-red-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Remove QR</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Column: UPI, Page Copy, Limits & Instructions (Collapsible, Collapsed by Default) */}
            <div className="lg:col-span-7 bg-[#0f1624] border border-slate-800 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setPaymentConfigExpanded((prev) => !prev)}
                aria-expanded={paymentConfigExpanded}
                className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-900/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CreditCard className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-white truncate">
                      UPI &amp; Payment Screen Configuration
                    </h4>
                    <div className="text-[11px] font-mono text-cyan-300/90 truncate mt-0.5">
                      {paymentSettings.upiId} · {paymentSettings.merchantName}
                    </div>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#090d16] border border-slate-800 text-[11px] font-medium text-slate-300 shrink-0">
                  <span>{paymentConfigExpanded ? 'Collapse' : 'Expand'}</span>
                  {paymentConfigExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>

              {paymentConfigExpanded && (
                <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        UPI ID
                      </label>
                      <input
                        type="text"
                        required
                        value={paymentSettings.upiId}
                        onChange={(e) =>
                          setPaymentSettings((prev) => ({ ...prev, upiId: e.target.value }))
                        }
                        placeholder="merchant@upi"
                        className="w-full px-3 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-sm font-mono text-cyan-300 focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        Payee / Merchant Name
                      </label>
                      <input
                        type="text"
                        required
                        value={paymentSettings.merchantName}
                        onChange={(e) =>
                          setPaymentSettings((prev) => ({ ...prev, merchantName: e.target.value }))
                        }
                        placeholder="SkillBattle UPI"
                        className="w-full px-3 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        Payment Page Title
                      </label>
                      <input
                        type="text"
                        value={paymentSettings.pageTitle}
                        onChange={(e) =>
                          setPaymentSettings((prev) => ({ ...prev, pageTitle: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        Payment Page Subtitle
                      </label>
                      <input
                        type="text"
                        value={paymentSettings.pageSubtitle}
                        onChange={(e) =>
                          setPaymentSettings((prev) => ({ ...prev, pageSubtitle: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        Min Add Coins
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={paymentSettings.minAddCoins}
                        onChange={(e) =>
                          setPaymentSettings((prev) => ({
                            ...prev,
                            minAddCoins: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        Max Add Coins
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={paymentSettings.maxAddCoins}
                        onChange={(e) =>
                          setPaymentSettings((prev) => ({
                            ...prev,
                            maxAddCoins: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        Coins per ₹1 (e.g. 10 = 100 Coins/₹10)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={paymentSettings.coinsPerRupee}
                        onChange={(e) =>
                          setPaymentSettings((prev) => ({
                            ...prev,
                            coinsPerRupee: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Payment Instructions
                    </label>
                    <textarea
                      rows={3}
                      value={paymentSettings.paymentInstructions}
                      onChange={(e) =>
                        setPaymentSettings((prev) => ({ ...prev, paymentInstructions: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Payment Confirmation Instructions
                    </label>
                    <textarea
                      rows={2}
                      value={paymentSettings.confirmationInstructions}
                      onChange={(e) =>
                        setPaymentSettings((prev) => ({
                          ...prev,
                          confirmationInstructions: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Payment Support Contact
                    </label>
                    <input
                      type="text"
                      value={paymentSettings.supportContact}
                      onChange={(e) =>
                        setPaymentSettings((prev) => ({ ...prev, supportContact: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Save Button */}
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={savingPaymentSettings}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs sm:text-sm font-semibold text-white cursor-pointer disabled:opacity-50 transition-colors"
            >
              {savingPaymentSettings ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Payment Settings</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Screenshot Lightbox Modal */}
      {screenshotModalUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setScreenshotModalUrl(null)}
        >
          <div
            className="relative max-w-lg w-full bg-[#0f1624] border border-slate-700 rounded-2xl p-3 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-white">Payment Screenshot Proof</span>
              <button
                type="button"
                onClick={() => setScreenshotModalUrl(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={screenshotModalUrl}
              alt="Payment Screenshot"
              className="w-full max-h-[75dvh] object-contain rounded-xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};
