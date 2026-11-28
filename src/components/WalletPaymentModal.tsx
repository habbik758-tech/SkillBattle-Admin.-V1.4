import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Download,
  ExternalLink,
  HelpCircle,
  ImagePlus,
  Loader2,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { DepositRequest, PaymentSettings, Player } from '../types';

interface WalletPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  paymentSettings: PaymentSettings;
  token: string;
  players?: Player[];
  initialCoins?: number;
  onPaymentSubmitted?: (deposit: DepositRequest) => void;
}

const COIN_PACKAGES = [100, 250, 500, 1000, 2500, 5000];

export const WalletPaymentModal: React.FC<WalletPaymentModalProps> = ({
  isOpen,
  onClose,
  paymentSettings,
  token,
  players = [],
  initialCoins,
  onPaymentSubmitted,
}) => {
  const rate = Math.max(1, Number(paymentSettings.coinsPerRupee) || 10);
  const minCoins = Math.max(1, Number(paymentSettings.minAddCoins) || 100);
  const maxCoins = Math.max(minCoins, Number(paymentSettings.maxAddCoins) || 50000);

  const [step, setStep] = useState<'amount' | 'pay' | 'success'>('amount');
  const [coinsInput, setCoinsInput] = useState<string>(String(initialCoins || minCoins));
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [utrRef, setUtrRef] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string>('');
  const [screenshotName, setScreenshotName] = useState<string>('');
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string>('');
  const [qrGenerating, setQrGenerating] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedDeposit, setSubmittedDeposit] = useState<DepositRequest | null>(null);

  const activePlayers = useMemo(
    () => players.filter((p) => p.status === 'active'),
    [players]
  );

  useEffect(() => {
    if (!isOpen) return;
    setStep('amount');
    setCoinsInput(String(Math.min(maxCoins, Math.max(minCoins, initialCoins || minCoins))));
    setUtrRef('');
    setScreenshotDataUrl('');
    setScreenshotName('');
    setError(null);
    setSubmittedDeposit(null);
    setCopiedUpi(false);
    if (activePlayers.length > 0 && !selectedPlayerId) {
      setSelectedPlayerId(activePlayers[0].id);
    }
  }, [isOpen, minCoins, maxCoins, initialCoins, activePlayers, selectedPlayerId]);

  const parsedCoins = useMemo(() => {
    const num = Math.floor(Number(coinsInput) || 0);
    return Number.isFinite(num) ? Math.max(0, num) : 0;
  }, [coinsInput]);

  const amountInr = useMemo(() => {
    if (parsedCoins <= 0) return 0;
    return Number((parsedCoins / rate).toFixed(2));
  }, [parsedCoins, rate]);

  const upiDeepLink = useMemo(() => {
    const params = new URLSearchParams({
      pa: paymentSettings.upiId || '',
      pn: paymentSettings.merchantName || 'SkillBattle',
      am: amountInr.toFixed(2),
      cu: 'INR',
      tn: `SkillBattle ${parsedCoins} Coins`,
    });
    return `upi://pay?${params.toString()}`;
  }, [paymentSettings.upiId, paymentSettings.merchantName, amountInr, parsedCoins]);

  const hasCustomQr = Boolean(paymentSettings.qrImageDataUrl && paymentSettings.qrImageDataUrl.trim().length > 0);
  const displayedQrSrc = hasCustomQr ? paymentSettings.qrImageDataUrl! : dynamicQrDataUrl;

  useEffect(() => {
    let active = true;
    if (!isOpen || step !== 'pay' || hasCustomQr || !paymentSettings.showQrCode) {
      return;
    }

    setQrGenerating(true);
    QRCode.toDataURL(upiDeepLink, {
      width: 340,
      margin: 2,
      color: {
        dark: '#0a0f1e',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setDynamicQrDataUrl(url);
      })
      .catch(() => {
        if (active) setDynamicQrDataUrl('');
      })
      .finally(() => {
        if (active) setQrGenerating(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, step, hasCustomQr, paymentSettings.showQrCode, upiDeepLink]);

  if (!isOpen) return null;

  const packageOptions = COIN_PACKAGES.filter((c) => c >= minCoins && c <= maxCoins);
  const finalPackages = packageOptions.length > 0 ? packageOptions : [minCoins];

  const handleProceedToPay = () => {
    setError(null);
    if (!paymentSettings.upiEnabled) {
      setError('UPI payments are currently disabled by the Admin.');
      return;
    }
    if (parsedCoins < minCoins || parsedCoins > maxCoins) {
      setError(`Please enter between ${minCoins.toLocaleString('en-IN')} and ${maxCoins.toLocaleString('en-IN')} Coins.`);
      return;
    }
    if (amountInr <= 0) {
      setError('Payable amount must be greater than ₹0.');
      return;
    }
    setStep('pay');
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(paymentSettings.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setError('Unable to copy automatically. Please select and copy the UPI ID manually.');
    }
  };

  const handleDownloadQr = () => {
    if (!displayedQrSrc) return;
    const link = document.createElement('a');
    link.href = displayedQrSrc;
    link.download = `skillbattle-upi-qr-${parsedCoins}coins.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setError('Please upload a JPG, PNG, or WEBP screenshot.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('Screenshot size must be under 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshotDataUrl(reader.result);
        setScreenshotName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanedUtr = utrRef.replace(/\s+/g, '');
    if (cleanedUtr.length < 6) {
      setError('Please enter a valid UTR / Transaction ID (minimum 6 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/deposits/test-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          playerId: selectedPlayerId || undefined,
          coinAmount: parsedCoins,
          amount: amountInr,
          utrRef: cleanedUtr,
          method: 'UPI QR',
          screenshotDataUrl: screenshotDataUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to submit payment request.');
        return;
      }
      setSubmittedDeposit(data.deposit);
      setStep('success');
      if (onPaymentSubmitted && data.deposit) {
        onPaymentSubmitted(data.deposit);
      }
    } catch {
      setError('Network error while submitting payment request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[94dvh] bg-[#070b14] border border-purple-500/25 sm:rounded-2xl rounded-t-2xl shadow-2xl shadow-purple-950/40 flex flex-col overflow-hidden">
        {/* Top Gaming Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#0d1428] via-[#131836] to-[#0c162c] border-b border-slate-800/90 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 'pay' && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep('amount');
                }}
                aria-label="Back to amount selection"
                className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-700/80 text-slate-300 hover:text-white cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-purple-900/30 shrink-0">
              <Trophy className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">SkillBattle</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/30 text-purple-200 font-semibold">
                  WALLET PAY
                </span>
              </div>
              <h3 className="text-sm font-bold text-white truncate">
                {paymentSettings.pageTitle || 'Add Coins via UPI'}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === 'amount' && (
            <div className="space-y-4">
              {!paymentSettings.upiEnabled && (
                <div className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-700/60 text-xs text-amber-200">
                  UPI Payments are currently disabled in Admin Payment Settings. Enable UPI payments to accept user deposits.
                </div>
              )}

              <div className="bg-[#0d1526]/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Select Coin Package
                  </span>
                  <span className="text-[11px] font-mono text-cyan-300">
                    {rate} Coins = ₹1.00
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {finalPackages.map((pkg) => {
                    const active = parsedCoins === pkg;
                    const pkgInr = (pkg / rate).toFixed(pkg % rate === 0 ? 0 : 2);
                    return (
                      <button
                        key={pkg}
                        type="button"
                        onClick={() => {
                          setError(null);
                          setCoinsInput(String(pkg));
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-gradient-to-br from-purple-600/25 to-cyan-500/20 border-cyan-400/70 text-white shadow-sm'
                            : 'bg-[#090f1d] border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-1 font-mono font-bold text-sm tabular-nums">
                          <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>{pkg.toLocaleString('en-IN')}</span>
                        </div>
                        <div className="text-[11px] font-mono text-cyan-300 mt-0.5 tabular-nums">
                          ₹{pkgInr}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1">
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Or Enter Custom Coins ({minCoins.toLocaleString('en-IN')} – {maxCoins.toLocaleString('en-IN')})
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={minCoins}
                      max={maxCoins}
                      value={coinsInput}
                      onChange={(e) => {
                        setError(null);
                        setCoinsInput(e.target.value);
                      }}
                      className="w-full px-3.5 py-2.5 pr-24 rounded-xl bg-[#070b14] border border-slate-700 text-white font-mono text-sm focus:outline-none focus:border-cyan-400"
                      placeholder={`Min ${minCoins} Coins`}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-cyan-300">
                      = ₹{amountInr.toFixed(2)}
                    </span>
                  </div>
                </div>

                {activePlayers.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Simulate Request for Player Account
                    </label>
                    <select
                      value={selectedPlayerId}
                      onChange={(e) => setSelectedPlayerId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#070b14] border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
                    >
                      {activePlayers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.uid}) · Wallet: {p.walletBalance.toLocaleString('en-IN')}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Payable Summary Card */}
              <div className="bg-gradient-to-br from-purple-950/40 via-[#0d1526] to-cyan-950/30 border border-purple-500/30 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Amount to Pay
                  </div>
                  <div className="text-2xl font-mono font-bold text-white tabular-nums mt-0.5">
                    ₹{amountInr.toFixed(2)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Coins Package</div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 font-mono text-xs font-bold mt-1">
                    <Coins className="w-3.5 h-3.5" />
                    <span>{parsedCoins.toLocaleString('en-IN')} Coins</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={!paymentSettings.upiEnabled}
                onClick={handleProceedToPay}
                className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 hover:from-purple-500 hover:to-cyan-400 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-purple-950/40 transition-all cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>Pay Now · ₹{amountInr.toFixed(2)}</span>
              </button>
            </div>
          )}

          {step === 'pay' && (
            <div className="space-y-4">
              {/* Merchant & Dynamic Amount Glass Card */}
              <div className="bg-gradient-to-br from-[#121936]/90 via-[#0c1426] to-[#0b1b2b]/90 border border-purple-500/30 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      Payee / Merchant
                    </div>
                    <div className="text-sm font-bold text-white truncate mt-0.5">
                      {paymentSettings.merchantName}
                    </div>
                    {paymentSettings.pageSubtitle && (
                      <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                        {paymentSettings.pageSubtitle}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 font-mono text-xs font-bold">
                      <Coins className="w-3.5 h-3.5" />
                      <span>{parsedCoins.toLocaleString('en-IN')} Coins</span>
                    </span>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      AMOUNT TO PAY
                    </div>
                    <div className="text-3xl font-mono font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-white via-cyan-200 to-purple-200 tabular-nums">
                      ₹{amountInr.toFixed(2)}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Verified UPI</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* QR Code Card */}
              {paymentSettings.showQrCode && (
                <div className="bg-[#0d1526]/90 border border-slate-800 rounded-2xl p-4 flex flex-col items-center text-center space-y-3">
                  <div className="bg-white rounded-2xl p-3 shadow-xl border border-slate-200 flex items-center justify-center w-56 h-56 sm:w-60 sm:h-60 overflow-hidden">
                    {qrGenerating && !hasCustomQr ? (
                      <div className="flex flex-col items-center gap-2 text-slate-600">
                        <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
                        <span className="text-xs font-medium">Generating UPI QR...</span>
                      </div>
                    ) : displayedQrSrc ? (
                      <img
                        src={displayedQrSrc}
                        alt="UPI Payment QR Code"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="text-xs text-slate-500 px-3">
                        QR preview unavailable. Use UPI ID below.
                      </div>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    <span>
                      {hasCustomQr
                        ? 'Scan Admin QR with PhonePe, GPay, Paytm, or BHIM'
                        : `Dynamic UPI QR pre-filled for ₹${amountInr.toFixed(2)}`}
                    </span>
                  </div>

                  {/* UPI ID Copy Box */}
                  <div className="w-full bg-[#070b14] border border-slate-700/80 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2">
                    <div className="text-left min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        UPI ID
                      </div>
                      <div className="font-mono text-xs sm:text-sm text-cyan-300 truncate">
                        {paymentSettings.upiId}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Copy UPI ID</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Action Buttons: Download QR & Pay in UPI App */}
                  {(paymentSettings.showDownloadQrButton || paymentSettings.showPayNowButton) && (
                    <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {paymentSettings.showDownloadQrButton && (
                        <button
                          type="button"
                          disabled={!displayedQrSrc}
                          onClick={handleDownloadQr}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-4 h-4 text-cyan-400" />
                          <span>Download QR</span>
                        </button>
                      )}
                      {paymentSettings.showPayNowButton && (
                        <a
                          href={upiDeepLink}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 hover:from-purple-500 hover:to-cyan-400 text-xs font-bold text-white inline-flex items-center justify-center gap-2 shadow-md shadow-purple-950/30"
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Pay in UPI App</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* If QR Code hidden by Admin, still display UPI ID + Pay in UPI App */}
              {!paymentSettings.showQrCode && (
                <div className="bg-[#0d1526]/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="w-full bg-[#070b14] border border-slate-700/80 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        UPI ID
                      </div>
                      <div className="font-mono text-sm text-cyan-300 truncate">
                        {paymentSettings.upiId}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-cyan-400" />}
                      <span>{copiedUpi ? 'Copied' : 'Copy UPI ID'}</span>
                    </button>
                  </div>
                  {paymentSettings.showPayNowButton && (
                    <a
                      href={upiDeepLink}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 text-xs font-bold text-white inline-flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Pay in UPI App</span>
                    </a>
                  )}
                </div>
              )}

              {/* Payment Instructions */}
              {paymentSettings.paymentInstructions && (
                <div className="bg-[#0d1526]/80 border border-slate-800 rounded-2xl p-3.5 space-y-1.5">
                  <div className="text-xs font-semibold text-white">Payment Instructions</div>
                  <p className="text-xs text-slate-300 whitespace-pre-line leading-relaxed">
                    {paymentSettings.paymentInstructions}
                  </p>
                </div>
              )}

              {/* Submit UTR & Screenshot Form */}
              <form
                onSubmit={handleSubmitPayment}
                className="bg-[#0d1526]/90 border border-cyan-500/25 rounded-2xl p-4 space-y-3"
              >
                <div>
                  <h4 className="text-sm font-bold text-white">Verify Payment &amp; Claim Coins</h4>
                  {paymentSettings.confirmationInstructions && (
                    <p className="text-xs text-slate-400 mt-0.5">
                      {paymentSettings.confirmationInstructions}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    UTR / Transaction ID <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={utrRef}
                    onChange={(e) => setUtrRef(e.target.value)}
                    placeholder="Enter 12-digit UTR or Transaction Ref"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070b14] border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Payment Screenshot (Optional · JPG, PNG, WEBP)
                  </label>
                  {screenshotDataUrl ? (
                    <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#070b14] border border-slate-700">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={screenshotDataUrl}
                          alt="Uploaded payment proof"
                          className="w-12 h-12 rounded-lg object-cover border border-slate-700 shrink-0"
                        />
                        <span className="text-xs text-slate-300 truncate">{screenshotName || 'Screenshot attached'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setScreenshotDataUrl('');
                          setScreenshotName('');
                        }}
                        className="p-2 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-300 cursor-pointer shrink-0"
                        aria-label="Remove screenshot"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-slate-700 hover:border-cyan-500/60 bg-[#070b14] text-xs text-slate-300 cursor-pointer transition-colors">
                      <ImagePlus className="w-4 h-4 text-cyan-400" />
                      <span>Upload Payment Screenshot</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleScreenshotUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Submitting Request...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Submit Payment Request</span>
                    </>
                  )}
                </button>
              </form>

              {/* Support Footer */}
              {paymentSettings.supportContact && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#0b1120] border border-slate-800/80 flex items-start gap-2 text-xs text-slate-400">
                  <HelpCircle className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <span className="break-words">{paymentSettings.supportContact}</span>
                </div>
              )}
            </div>
          )}

          {step === 'success' && submittedDeposit && (
            <div className="py-4 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9 text-emerald-400" />
              </div>
              <div className="space-y-1">
                <h4 className="text-lg font-bold text-white">Payment Request Submitted!</h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Your request is now <span className="text-amber-400 font-semibold">Pending</span> review. Coins will be credited to the wallet immediately once approved by Admin.
                </p>
              </div>

              <div className="bg-[#0d1526] border border-slate-800 rounded-2xl p-4 text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Request Code</span>
                  <span className="font-mono font-bold text-white">{submittedDeposit.code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Player</span>
                  <span className="font-semibold text-white">
                    {submittedDeposit.playerName} ({submittedDeposit.playerUid})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Requested Coins</span>
                  <span className="font-mono font-bold text-amber-300">
                    {(submittedDeposit.coinAmount || submittedDeposit.amount).toLocaleString('en-IN')} Coins
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Amount Paid</span>
                  <span className="font-mono font-bold text-cyan-300">
                    ₹{submittedDeposit.amount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">UTR / Transaction ID</span>
                  <span className="font-mono text-emerald-300">{submittedDeposit.utrRef}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setStep('amount');
                    setUtrRef('');
                    setScreenshotDataUrl('');
                    setScreenshotName('');
                    setSubmittedDeposit(null);
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
                >
                  New Payment
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 text-xs font-bold text-white cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
