import React, { useState, useEffect } from 'react';
import {
  Shield,
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  UserPlus,
  LogIn,
  User,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { AuthSession } from '../types';

interface AdminLoginProps {
  onAdminAuthenticated: (session: AuthSession) => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onAdminAuthenticated }) => {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [isFreshSetup, setIsFreshSetup] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [adminName, setAdminName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/api/admin/status')
      .then((res) => res.json())
      .then((data) => {
        if (!mounted) return;
        const configured = Boolean(data.isConfigured);
        setIsFreshSetup(!configured);
        setAuthMode(configured ? 'login' : 'signup');
      })
      .catch(() => {
        if (!mounted) return;
        setIsFreshSetup(false);
        setAuthMode('login');
      })
      .finally(() => {
        if (mounted) setCheckingStatus(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (authMode === 'signup' && password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setLoading(true);

    try {
      const endpoint = authMode === 'signup' ? '/api/admin/register' : '/api/admin/login';
      const payload =
        authMode === 'signup'
          ? { name: adminName.trim() || 'SkillBattle Admin', email: email.trim(), password }
          : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (authMode === 'signup' && res.status === 403) {
          setIsFreshSetup(false);
          setAuthMode('login');
        }
        setError(data.error || 'Authentication failed.');
        setLoading(false);
        return;
      }

      onAdminAuthenticated({
        token: data.token,
        user: data.user,
      });
    } catch {
      setError('Network error while connecting to SkillBattle authentication server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#060911] text-slate-100 flex flex-col justify-between">
      {/* Top Bar */}
      <header className="h-14 sm:h-16 flex items-center justify-between gap-4 px-4 sm:px-8 border-b border-slate-800/80 bg-[#0b101d]/90 backdrop-blur-md">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center">
            <Shield className="w-4 h-4 text-cyan-400" />
          </div>
          <span className="text-base font-bold tracking-tight text-white">SkillBattle Admin</span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
          <span>Tournament Operations</span>
        </div>
      </header>

      {/* Main Auth Card */}
      <main className="flex-1 flex items-center justify-center px-3.5 py-6 sm:px-4 sm:py-12">
        <div className="w-full max-w-md bg-[#0c1322] border border-slate-800/90 rounded-2xl p-5 sm:p-7 shadow-xl shadow-black/40">
          <div className="mb-5">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 mb-3">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              {authMode === 'login' ? 'Admin Sign In' : 'Create Admin Account'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 leading-relaxed">
              {authMode === 'login'
                ? 'Sign in with your administrator credentials to manage players, matches, and payouts.'
                : 'Fresh installation ready. Create your primary administrator account to begin.'}
            </p>
          </div>

          {checkingStatus ? (
            <div className="space-y-3 py-4">
              <div className="h-10 bg-slate-800/60 rounded-xl animate-pulse" />
              <div className="h-11 bg-slate-800/60 rounded-xl animate-pulse" />
              <div className="h-11 bg-slate-800/60 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {isFreshSetup && authMode === 'signup' && (
                <div className="mb-4 p-3 rounded-xl bg-cyan-950/35 border border-cyan-800/50 flex items-center gap-2.5 text-xs text-cyan-200">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Clean workspace initialized — create your primary administrator account.</span>
                </div>
              )}

              {/* Show Login / Sign Up switch only during initial unconfigured setup */}
              {isFreshSetup && (
                <div className="grid grid-cols-2 gap-1 p-1 mb-4 bg-[#060911] border border-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setShowPassword(false);
                      setShowConfirmPassword(false);
                      setError(null);
                    }}
                    className={`min-h-[42px] flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      authMode === 'login'
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Admin Login</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup');
                      setShowPassword(false);
                      setShowConfirmPassword(false);
                      setError(null);
                    }}
                    className={`min-h-[42px] flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      authMode === 'signup'
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Admin Sign Up</span>
                  </button>
                </div>
              )}

              {error && (
                <div className="mb-4 p-3.5 rounded-xl bg-red-950/60 border border-red-800/70 flex items-start gap-2.5 text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">{error}</div>
                </div>
              )}

              <form onSubmit={handleSubmit} autoComplete="off" className="space-y-3.5">
                {authMode === 'signup' && (
                  <div key="admin-name-field">
                    <label htmlFor="admin-full-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Administrator Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="admin-full-name"
                        name="admin_full_name"
                        type="text"
                        required
                        autoComplete="off"
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                        placeholder="Enter administrator name"
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-[#060911] border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition-colors"
                      />
                    </div>
                  </div>
                )}

                <div key="admin-email-field">
                  <label htmlFor="admin-email-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Admin Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-email-input"
                      name="admin_email_address"
                      type="email"
                      required
                      autoComplete="off"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@skillbattle.app"
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-[#060911] border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition-colors"
                    />
                  </div>
                </div>

                <div key="admin-password-field">
                  <label htmlFor="admin-password-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {authMode === 'signup' ? 'Create Password (min 6 chars)' : 'Admin Password'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-password-input"
                      name="admin_password_secret"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={authMode === 'signup' ? 'Choose a strong password' : 'Enter your password'}
                      className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-[#060911] border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {authMode === 'signup' && (
                  <div key="admin-confirm-password-field">
                    <label htmlFor="admin-confirm-password-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="admin-confirm-password-input"
                        name="admin_confirm_password_secret"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-[#060911] border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] flex items-center justify-center gap-2 py-2.5 px-4 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <span>
                    {loading
                      ? 'Authenticating...'
                      : authMode === 'signup'
                      ? 'Create Admin & Enter Console'
                      : 'Sign In to Console'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      </main>

      <footer className="px-4 py-3.5 border-t border-slate-800/60 text-center text-xs text-slate-500">
        SkillBattle Operations Console · Role-Verified Admin Access
      </footer>
    </div>
  );
};
