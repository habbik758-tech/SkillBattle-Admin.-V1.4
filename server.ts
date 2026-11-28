import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'skillbattle-db.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'skillbattle-sessions.json');

export type PlayerStatus = 'active' | 'blocked';
export type MatchStatus = 'upcoming' | 'active' | 'completed' | 'cancelled';
export type MatchFormat = 'Solo' | 'Duo' | 'Squad';
export type WithdrawalStatus = 'pending' | 'approved' | 'rejected';

interface StoredPlayer {
  id: string;
  uid: string;
  name: string;
  email: string;
  gameId: string;
  gameName?: string;
  gameUid?: string;
  passwordHash: string;
  salt: string;
  role: 'player';
  walletBalance: number;
  winningBalance?: number;
  totalWinnings: number;
  matchesPlayed: number;
  matchesWon: number;
  totalKills: number;
  status: PlayerStatus;
  createdAt: string;
  lastActiveAt: string;
}

interface StoredAdmin {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  role: 'admin';
  claimedAt: string;
}

interface MatchParticipant {
  playerId: string;
  uid: string;
  playerName: string;
  gameId: string;
  joinedAt: string;
  kills: number;
  rank: number | null;
  prizeWon: number;
  resultUpdated?: boolean;
}

interface StoredMatch {
  id: string;
  code: string;
  title: string;
  game: string;
  map: string;
  format: MatchFormat;
  entryFee: number;
  prizePool: number;
  perKillPrize: number;
  maxPlayers: number;
  scheduledAt: string;
  status: MatchStatus;
  roomId: string;
  roomPassword: string;
  winnerUid?: string;
  winnerName?: string;
  refunded?: boolean;
  publishedToUserPanel?: boolean;
  publishedAt?: string;
  categoryId?: string;
  rank1Prize?: number;
  rank2Prize?: number;
  rank3Prize?: number;
  bannerUrl?: string;
  participants: MatchParticipant[];
}

interface StoredWithdrawal {
  id: string;
  code: string;
  playerId: string;
  playerUid: string;
  playerName: string;
  playerEmail: string;
  amount: number;
  method: 'UPI' | 'Bank Transfer';
  destination: string;
  status: WithdrawalStatus;
  requestedAt: string;
  processedAt?: string;
  adminNote?: string;
}

export type DepositStatus = 'PENDING' | 'SUCCESS' | 'REJECTED';

interface StoredDeposit {
  id: string;
  code: string;
  playerId: string;
  playerUid: string;
  playerName: string;
  amount: number;
  coinAmount?: number;
  coinsCredited?: number;
  method: string;
  utrRef: string;
  screenshotDataUrl?: string;
  status: DepositStatus;
  requestedAt: string;
  processedAt?: string;
  creditedAt?: string;
  adminNote?: string;
  rejectionReason?: string;
}

interface PaymentSettings {
  upiEnabled: boolean;
  upiId: string;
  merchantName: string;
  qrImageDataUrl?: string;
  pageTitle: string;
  pageSubtitle: string;
  paymentInstructions: string;
  confirmationInstructions: string;
  supportContact: string;
  minAddCoins: number;
  maxAddCoins: number;
  coinsPerRupee: number;
  showQrCode: boolean;
  showPayNowButton: boolean;
  showDownloadQrButton: boolean;
  updatedAt?: string;
}

interface AppControlSettings {
  maintenanceMode: boolean;
  registrationsEnabled: boolean;
  minWithdrawal: number;
  maxWithdrawal?: number;
  merchantUpiId: string;
  upiLabel: string;
  supportEmail: string;
  supportTelegram: string;
  referralFriendBonus: number;
  referralOwnerBonus: number;
  promoChallengeReward: number;
  autoVerifyDeposits?: boolean;
}

interface TournamentCategory {
  id: string;
  slug: string;
  title: string;
  shortTag: string;
  accentGradient: string;
  artVariant: 'battle' | 'headshot' | 'yellow' | 'promo';
  badgeLabel: string;
  isPrivateContest?: boolean;
  bannerUrl?: string;
}

interface BannerItem {
  id: string;
  imageUrl: string;
  badgeText?: string;
  title?: string;
  subtitle?: string;
  targetMatchId?: string;
  active: boolean;
}

interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  category?: string;
  date: string;
  pinned?: boolean;
}

interface AppNotification {
  id: string;
  title: string;
  body: string;
  targetUserId?: string;
  createdAt: string;
}

interface PromoSubmission {
  id: string;
  userId: string;
  playerName?: string;
  videoUrl: string;
  channelName: string;
  status: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
  rewardAmount?: number;
  adminNote?: string;
  createdAt: string;
}

interface SupportTicket {
  id: string;
  userId: string;
  username: string;
  subject: string;
  message: string;
  status: 'Open' | 'Resolved';
  adminReply?: string;
  createdAt: string;
  updatedAt?: string;
}

interface FeedbackEntry {
  id: string;
  username: string;
  rating: number;
  comment: string;
  createdAt: string;
  avatarUrl?: string;
}

interface DatabaseSchema {
  adminAccount: StoredAdmin | null;
  adminAccounts?: StoredAdmin[];
  players: StoredPlayer[];
  matches: StoredMatch[];
  withdrawals: StoredWithdrawal[];
  deposits?: StoredDeposit[];
  appSettings?: AppControlSettings;
  paymentSettings?: PaymentSettings;
  categories?: TournamentCategory[];
  banners?: BannerItem[];
  announcements?: AnnouncementItem[];
  notifications?: AppNotification[];
  promoSubmissions?: PromoSubmission[];
  tickets?: SupportTicket[];
  feedbacks?: FeedbackEntry[];
}

interface ActiveSession {
  token: string;
  userId: string;
  uid?: string;
  name: string;
  email: string;
  role: 'admin' | 'player';
  createdAt: number;
}

// Server-side persistent session store (tokens never stored in localStorage; survives server restarts)
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

class PersistentSessionMap extends Map<string, ActiveSession> {
  constructor() {
    super();
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(SESSIONS_FILE)) return;
      const raw = fs.readFileSync(SESSIONS_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const cutoff = Date.now() - SESSION_MAX_AGE_MS;
      for (const entry of parsed) {
        if (
          Array.isArray(entry) &&
          entry.length === 2 &&
          typeof entry[0] === 'string' &&
          entry[1] &&
          typeof entry[1] === 'object' &&
          typeof entry[1].createdAt === 'number' &&
          entry[1].createdAt >= cutoff
        ) {
          super.set(entry[0], entry[1] as ActiveSession);
        }
      }
    } catch {
      // Ignore corrupt session cache on startup
    }
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpFile = `${SESSIONS_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(Array.from(this.entries())), 'utf-8');
      fs.renameSync(tmpFile, SESSIONS_FILE);
    } catch {
      // Ignore disk write failure
    }
  }

  override set(key: string, value: ActiveSession): this {
    super.set(key, value);
    this.persist();
    return this;
  }

  override delete(key: string): boolean {
    const removed = super.delete(key);
    if (removed) {
      this.persist();
    }
    return removed;
  }
}

const sessions = new PersistentSessionMap();
const revokedTokens = new Set<string>();

const RUNTIME_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured || RUNTIME_SESSION_SECRET;
}

function createSignedSessionToken(payload: Omit<ActiveSession, 'token'>): string {
  const body = {
    ...payload,
    exp: payload.createdAt + SESSION_MAX_AGE_MS,
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `sb1.${encoded}.${sig}`;
}

function verifySignedSessionToken(token: string): ActiveSession | null {
  if (!token.startsWith('sb1.') || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSigningSecret())
      .update(encoded)
      .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as ActiveSession & {
      exp?: number;
    };
    if (
      !parsed ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.email !== 'string' ||
      (parsed.role !== 'admin' && parsed.role !== 'player') ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }

    return {
      token,
      userId: parsed.userId,
      uid: parsed.uid,
      name: parsed.name,
      email: parsed.email,
      role: parsed.role,
      createdAt: parsed.createdAt || Date.now(),
    };
  } catch {
    return null;
  }
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash: derivedKey, salt: usedSalt };
}

function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyPlainSecret(input: string, secret: string): boolean {
  const a = Buffer.from(input);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function createInitialSeedData(): DatabaseSchema {
  const DEFAULT_APP_SETTINGS: AppControlSettings = {
    maintenanceMode: false,
    registrationsEnabled: true,
    minWithdrawal: 20,
    maxWithdrawal: 10000,
    merchantUpiId: 'merchant@upi',
    upiLabel: 'SkillBattle UPI',
    supportEmail: 'support@skillbattle.app',
    supportTelegram: 'https://t.me/skillbattle_support',
    referralFriendBonus: 15,
    referralOwnerBonus: 10,
    promoChallengeReward: 250,
    autoVerifyDeposits: false,
  };

  const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
    upiEnabled: true,
    upiId: 'merchant@upi',
    merchantName: 'SkillBattle UPI',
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
    updatedAt: new Date().toISOString(),
  };

  const DEFAULT_CATEGORIES: TournamentCategory[] = [
    {
      id: 'cat-battle-royale',
      slug: 'battle-royale',
      title: 'BATTLE ROYALE',
      shortTag: '48 Players · Full Map',
      accentGradient: 'from-amber-500/80 via-orange-600/60 to-zinc-950',
      artVariant: 'battle',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-ff-survival',
      slug: 'ff-survival',
      title: 'FF SURVIVAL',
      shortTag: 'Last Man Standing',
      accentGradient: 'from-cyan-500/80 via-blue-700/60 to-zinc-950',
      artVariant: 'yellow',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-loss-heal-lw',
      slug: 'loss-heal-lw',
      title: 'LOSS/HEAL LW',
      shortTag: 'Lone Wolf Special',
      accentGradient: 'from-rose-600/80 via-red-700/60 to-zinc-950',
      artVariant: 'promo',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-cs-lw-1v1',
      slug: 'cs-lw-1v1',
      title: 'CS/LW 1V1',
      shortTag: '1v1 Custom Room',
      accentGradient: 'from-zinc-600/80 via-neutral-800/60 to-black',
      artVariant: 'headshot',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-cs-lw-2v2',
      slug: 'cs-lw-2v2',
      title: 'CS/LW 2V2',
      shortTag: 'Duo Clash Squad',
      accentGradient: 'from-sky-500/80 via-indigo-800/60 to-zinc-950',
      artVariant: 'headshot',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-10-only',
      slug: '10-only',
      title: '₹10 ONLY',
      shortTag: 'Quick ₹10 Entry',
      accentGradient: 'from-emerald-500/80 via-teal-800/60 to-zinc-950',
      artVariant: 'yellow',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-only-head-1v1',
      slug: 'only-head-1v1',
      title: 'ONLY HEAD 1V1',
      shortTag: 'Headshot Only Mode',
      accentGradient: 'from-blue-600/80 via-violet-800/60 to-zinc-950',
      artVariant: 'headshot',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-only-head-2v2',
      slug: 'only-head-2v2',
      title: 'ONLY HEAD 2V2',
      shortTag: '2v2 Headshot Rules',
      accentGradient: 'from-red-600/80 via-rose-900/60 to-zinc-950',
      artVariant: 'promo',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-low-mix-2v2',
      slug: 'low-mix-2v2',
      title: 'LOW MIX 2V2',
      shortTag: '2v2 Balanced Guns',
      accentGradient: 'from-amber-400/80 via-yellow-700/60 to-zinc-950',
      artVariant: 'battle',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-gun-pro',
      slug: 'gun-pro',
      title: 'GUN PRO',
      shortTag: 'Weapon Mastery',
      accentGradient: 'from-indigo-500/80 via-blue-900/60 to-zinc-950',
      artVariant: 'headshot',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-cs-4v4',
      slug: 'cs-4v4',
      title: 'CS 4V4',
      shortTag: 'Squad 4v4 Battle',
      accentGradient: 'from-orange-500/80 via-red-800/60 to-zinc-950',
      artVariant: 'promo',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-free-match',
      slug: 'free-match',
      title: 'FREE MATCH',
      shortTag: '₹0 Entry · Win Coins',
      accentGradient: 'from-sky-400/80 via-cyan-800/60 to-zinc-950',
      artVariant: 'battle',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-giveaway-sc',
      slug: 'giveaway-x-sc',
      title: 'GIVEAWAY X SC',
      shortTag: 'Mega Prize Pool',
      accentGradient: 'from-purple-500/80 via-fuchsia-900/60 to-zinc-950',
      artVariant: 'yellow',
      badgeLabel: 'FREE FIRE INDIA',
    },
    {
      id: 'cat-pvt-contest',
      slug: 'pvt-contest',
      title: 'PVT CONTEST',
      shortTag: 'Private 1v1 / 2v2 / 4v4',
      accentGradient: 'from-emerald-600/80 via-zinc-800/60 to-black',
      artVariant: 'headshot',
      badgeLabel: 'PRIVATE ROOM',
      isPrivateContest: true,
    },
  ];

  return {
    adminAccount: null,
    adminAccounts: [],
    players: [],
    matches: [],
    withdrawals: [],
    deposits: [],
    appSettings: DEFAULT_APP_SETTINGS,
    paymentSettings: DEFAULT_PAYMENT_SETTINGS,
    categories: DEFAULT_CATEGORIES,
    banners: [],
    announcements: [],
    notifications: [],
    promoSubmissions: [],
    tickets: [],
    feedbacks: [],
  };
}

function isSafeHttpUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeImageSource(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 4 * 1024 * 1024) return false;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

function loadDb(): DatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const seed = createInitialSeedData();
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf-8');
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    if (Array.isArray(parsed.players)) {
      parsed.players = parsed.players.map((p) => {
        const hasWinField = typeof p.winningBalance === 'number' && Number.isFinite(p.winningBalance);
        let walletBalance = Math.max(0, Number(p.walletBalance) || 0);
        let winningBalance = hasWinField ? Math.max(0, Number(p.winningBalance) || 0) : 0;
        if (!hasWinField && (Number(p.totalWinnings) || 0) > 0 && walletBalance > 0) {
          winningBalance = Math.round(walletBalance * 0.5);
          walletBalance = Math.max(0, walletBalance - winningBalance);
        }
        return {
          ...p,
          walletBalance,
          winningBalance,
          gameName: p.gameId,
          gameUid: p.gameUid || p.uid,
        };
      });
    }
    if (Array.isArray(parsed.matches)) {
      parsed.matches = parsed.matches.map((m) => ({
        ...m,
        code: typeof m.code === 'string' && m.code.startsWith('M-') ? `#${m.code.slice(2)}` : m.code,
      }));
    }
    if (!parsed.appSettings) {
      parsed.appSettings = seed.appSettings;
    } else {
      if (parsed.appSettings.autoVerifyDeposits === undefined) {
        parsed.appSettings.autoVerifyDeposits = false;
      }
      if (parsed.appSettings.maxWithdrawal === undefined) {
        parsed.appSettings.maxWithdrawal = 10000;
      }
    }
    if (!parsed.paymentSettings) {
      parsed.paymentSettings = {
        ...seed.paymentSettings!,
        upiId: parsed.appSettings?.merchantUpiId || seed.paymentSettings!.upiId,
        merchantName: parsed.appSettings?.upiLabel || seed.paymentSettings!.merchantName,
      };
    }
    if (!Array.isArray(parsed.categories)) parsed.categories = seed.categories;
    if (!Array.isArray(parsed.banners)) parsed.banners = seed.banners;
    if (!Array.isArray(parsed.announcements)) parsed.announcements = seed.announcements;
    if (!Array.isArray(parsed.notifications)) parsed.notifications = seed.notifications;
    if (!Array.isArray(parsed.promoSubmissions)) parsed.promoSubmissions = seed.promoSubmissions;
    if (!Array.isArray(parsed.tickets)) parsed.tickets = seed.tickets;
    if (!Array.isArray(parsed.feedbacks)) parsed.feedbacks = seed.feedbacks;
    if (!Array.isArray(parsed.deposits)) parsed.deposits = seed.deposits;
    return parsed;
  } catch {
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf-8');
    return seed;
  }
}

function saveDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

function sanitizePlayer(p: StoredPlayer) {
  const { passwordHash: _ph, salt: _s, ...safe } = p;
  return safe;
}

function getSessionFromHeader(req: Request): ActiveSession | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token || revokedTokens.has(token)) return null;
  const stored = sessions.get(token);
  if (stored) {
    if (Date.now() - stored.createdAt > SESSION_MAX_AGE_MS) {
      sessions.delete(token);
      return null;
    }
    return stored;
  }
  return verifySignedSessionToken(token);
}

// Middleware: strictly verifies admin authentication and role === 'admin'
function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const session = getSessionFromHeader(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please log in as an administrator.' });
    return;
  }
  if (session.role !== 'admin') {
    res.status(403).json({
      error: 'Access denied. Normal player accounts are strictly prohibited from accessing Admin functions.',
    });
    return;
  }

  const db = loadDb();
  const envConfigured = Boolean(process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim());
  if (session.userId === 'adm-env') {
    if (!envConfigured) {
      sessions.delete(session.token);
      res.status(401).json({ error: 'Admin session expired. Please sign up or log in again.' });
      return;
    }
  } else {
    const admins = db.adminAccounts || (db.adminAccount ? [db.adminAccount] : []);
    const exists = admins.some((a) => a.id === session.userId);
    if (!exists) {
      sessions.delete(session.token);
      res.status(401).json({ error: 'Admin account not found. Please create a fresh admin account.' });
      return;
    }
  }

  (req as Request & { adminSession: ActiveSession }).adminSession = session;
  next();
}

// Middleware: strictly verifies active player authentication
function requirePlayer(req: Request, res: Response, next: NextFunction) {
  const session = getSessionFromHeader(req);
  if (!session || session.role !== 'player') {
    res.status(401).json({ error: 'Player authentication required.' });
    return;
  }
  const db = loadDb();
  const player = db.players.find((p) => p.id === session.userId);
  if (!player) {
    sessions.delete(session.token);
    res.status(401).json({ error: 'Player account not found.' });
    return;
  }
  if (player.status === 'blocked') {
    sessions.delete(session.token);
    res.status(403).json({ error: 'Your player account has been blocked by an administrator.' });
    return;
  }
  (req as Request & { playerSession: ActiveSession; playerRecord: StoredPlayer }).playerSession = session;
  (req as Request & { playerSession: ActiveSession; playerRecord: StoredPlayer }).playerRecord = player;
  next();
}

function verifyDepositAutomatically(
  db: DatabaseSchema,
  deposit: StoredDeposit
): { approved: boolean; reason: string } {
  const normalizedUtr = String(deposit.utrRef || '').replace(/\s+/g, '');
  const nowIso = new Date().toISOString();

  if (!/^\d{12}$/.test(normalizedUtr)) {
    deposit.status = 'REJECTED';
    deposit.processedAt = nowIso;
    deposit.rejectionReason = 'Auto-rejected: Invalid UTR format (expected 12-digit numeric RRN)';
    deposit.adminNote = deposit.rejectionReason;
    return { approved: false, reason: deposit.adminNote };
  }

  const allDeposits = db.deposits || [];
  const duplicateUtr = allDeposits.some(
    (other) =>
      other.id !== deposit.id &&
      other.status === 'SUCCESS' &&
      String(other.utrRef || '').replace(/\s+/g, '') === normalizedUtr
  );
  if (duplicateUtr) {
    deposit.status = 'REJECTED';
    deposit.processedAt = nowIso;
    deposit.rejectionReason = 'Auto-rejected: Duplicate UTR reference already credited';
    deposit.adminNote = deposit.rejectionReason;
    return { approved: false, reason: deposit.adminNote };
  }

  if (!Number.isFinite(deposit.amount) || deposit.amount < 1 || deposit.amount > 50000) {
    deposit.status = 'REJECTED';
    deposit.processedAt = nowIso;
    deposit.rejectionReason = 'Auto-rejected: Deposit amount out of allowed range (₹1–₹50,000)';
    deposit.adminNote = deposit.rejectionReason;
    return { approved: false, reason: deposit.adminNote };
  }

  const player = db.players.find((p) => p.id === deposit.playerId);
  if (!player || player.status !== 'active') {
    deposit.status = 'REJECTED';
    deposit.processedAt = nowIso;
    deposit.rejectionReason = 'Auto-rejected: Player account not found or blocked';
    deposit.adminNote = deposit.rejectionReason;
    return { approved: false, reason: deposit.adminNote };
  }

  if (deposit.status !== 'PENDING' || deposit.creditedAt) {
    return { approved: false, reason: 'Already processed' };
  }

  deposit.status = 'SUCCESS';
  deposit.processedAt = nowIso;
  deposit.creditedAt = nowIso;
  const coinsToCredit = deposit.coinAmount && deposit.coinAmount > 0 ? deposit.coinAmount : deposit.amount;
  deposit.coinsCredited = coinsToCredit;
  deposit.adminNote = 'Auto-verified: Valid unique 12-digit UTR; wallet credited automatically';
  player.walletBalance += coinsToCredit;
  return { approved: true, reason: deposit.adminNote };
}

function runAutoVerifyPendingDeposits(db: DatabaseSchema): {
  processed: number;
  approvedCount: number;
  rejectedCount: number;
} {
  const deposits = db.deposits || [];
  const pendingChronological = deposits
    .filter((d) => d.status === 'PENDING')
    .sort((a, b) => new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime());

  let approvedCount = 0;
  let rejectedCount = 0;

  for (const deposit of pendingChronological) {
    const result = verifyDepositAutomatically(db, deposit);
    if (result.approved) approvedCount += 1;
    else rejectedCount += 1;
  }

  const processed = approvedCount + rejectedCount;
  if (processed > 0) {
    saveDb(db);
  }
  return { processed, approvedCount, rejectedCount };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Ensure DB exists on startup
  loadDb();

  // ============================================================================
  // ADMIN AUTHENTICATION & BOOTSTRAP ROUTES
  // ============================================================================

  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const db = loadDb();
    const envCredentialsConfigured = Boolean(
      process.env.ADMIN_EMAIL &&
        process.env.ADMIN_EMAIL.trim().length > 0 &&
        process.env.ADMIN_PASSWORD &&
        process.env.ADMIN_PASSWORD.trim().length > 0
    );
    const admins = db.adminAccounts || (db.adminAccount ? [db.adminAccount] : []);
    const isConfigured = admins.length > 0;

    res.json({
      isConfigured,
      envOverride: envCredentialsConfigured,
    });
  });

  // One-time Admin bootstrap route (locked once an administrator account is registered in DB)
  const handleAdminRegister = (req: Request, res: Response) => {
    const db = loadDb();
    const existingAdmins = db.adminAccounts || (db.adminAccount ? [db.adminAccount] : []);
    if (existingAdmins.length > 0) {
      res.status(403).json({
        error: 'Administrator account already exists. Please sign in with your admin credentials.',
      });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || 'SkillBattle Admin').trim();

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please provide a valid administrator email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Administrator password must be at least 6 characters.' });
      return;
    }

    // Ensure the email doesn't collide with a normal player account
    const existingPlayer = db.players.find((p) => p.email.toLowerCase() === email);
    if (existingPlayer) {
      res.status(403).json({
        error: 'This email belongs to a registered Player account. Normal players cannot register as Admin.',
      });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const adminAccount: StoredAdmin = {
      id: `adm-${Date.now()}`,
      name: name || 'SkillBattle Admin',
      email,
      passwordHash: hash,
      salt,
      role: 'admin',
      claimedAt: new Date().toISOString(),
    };

    db.adminAccounts = [adminAccount];
    db.adminAccount = adminAccount;
    saveDb(db);

    const sessionPayload: Omit<ActiveSession, 'token'> = {
      userId: adminAccount.id,
      name: adminAccount.name,
      email: adminAccount.email,
      role: 'admin',
      createdAt: Date.now(),
    };
    const token = createSignedSessionToken(sessionPayload);
    sessions.set(token, { token, ...sessionPayload });

    res.status(201).json({
      token,
      user: {
        id: adminAccount.id,
        name: adminAccount.name,
        email: adminAccount.email,
        role: 'admin',
      },
    });
  };

  app.post('/api/admin/claim', handleAdminRegister);
  app.post('/api/admin/register', handleAdminRegister);

  // Admin Login route with role verification
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const db = loadDb();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    // Check if this email belongs to a normal player account
    const matchingPlayer = db.players.find((p) => p.email.toLowerCase() === email);
    if (matchingPlayer) {
      res.status(403).json({
        error: 'Access Denied: Normal player accounts do not have permission to access the Admin Panel.',
      });
      return;
    }

    const envPassword = process.env.ADMIN_PASSWORD?.trim();
    const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

    if (envEmail && envPassword && email === envEmail && verifyPlainSecret(password, envPassword)) {
      const sessionPayload: Omit<ActiveSession, 'token'> = {
        userId: 'adm-env',
        name: 'SkillBattle Admin',
        email: envEmail,
        role: 'admin',
        createdAt: Date.now(),
      };
      const token = createSignedSessionToken(sessionPayload);
      sessions.set(token, { token, ...sessionPayload });

      res.json({
        token,
        user: {
          id: 'adm-env',
          name: 'SkillBattle Admin',
          email: envEmail,
          role: 'admin',
        },
      });
      return;
    }

    const admins = db.adminAccounts || (db.adminAccount ? [db.adminAccount] : []);
    if (admins.length === 0) {
      res.status(400).json({
        error: 'No admin account exists yet. Please switch to the "Admin Sign Up" tab above to create your admin account first.',
      });
      return;
    }

    const matchingAdmin = admins.find((a) => a.email.toLowerCase() === email);
    if (!matchingAdmin) {
      res.status(401).json({
        error: 'Invalid administrator email or password.',
      });
      return;
    }

    const passMatches = verifyPassword(password, matchingAdmin.passwordHash, matchingAdmin.salt);
    if (!passMatches) {
      res.status(401).json({
        error: 'Incorrect password for this administrator account.',
      });
      return;
    }

    const sessionPayload: Omit<ActiveSession, 'token'> = {
      userId: matchingAdmin.id,
      name: matchingAdmin.name,
      email: matchingAdmin.email,
      role: 'admin',
      createdAt: Date.now(),
    };
    const token = createSignedSessionToken(sessionPayload);
    sessions.set(token, { token, ...sessionPayload });

    res.json({
      token,
      user: {
        id: matchingAdmin.id,
        name: matchingAdmin.name,
        email: matchingAdmin.email,
        role: 'admin',
      },
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const session = getSessionFromHeader(req);
    if (session) {
      revokedTokens.add(session.token);
      sessions.delete(session.token);
    }
    res.json({ success: true });
  });

  app.get('/api/admin/me', requireAdmin, (req: Request, res: Response) => {
    const session = (req as Request & { adminSession: ActiveSession }).adminSession;
    res.json({
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.role,
      },
    });
  });

  // ============================================================================
  // ADMIN DASHBOARD & MANAGEMENT ROUTES (All protected by requireAdmin)
  // ============================================================================

  app.get('/api/admin/dashboard', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    if (db.appSettings?.autoVerifyDeposits === true) {
      runAutoVerifyPendingDeposits(db);
    }

    const totalPlayers = db.players.length;
    const activePlayers = db.players.filter((p) => p.status === 'active').length;
    const blockedPlayers = db.players.filter((p) => p.status === 'blocked').length;

    const totalMatches = db.matches.length;
    const activeMatches = db.matches.filter((m) => m.status === 'active').length;
    const upcomingMatches = db.matches.filter((m) => m.status === 'upcoming').length;
    const completedMatches = db.matches.filter((m) => m.status === 'completed').length;

    const totalWalletBalance = db.players.reduce(
      (sum, p) => sum + (Number(p.walletBalance) || 0) + (Number(p.winningBalance) || 0),
      0
    );

    const pendingWithdrawals = db.withdrawals.filter((w) => w.status === 'pending');
    const pendingWithdrawalsCount = pendingWithdrawals.length;
    const pendingWithdrawalsAmount = pendingWithdrawals.reduce((sum, w) => sum + w.amount, 0);
    const pendingDepositsCount = (db.deposits || []).filter((d) => d.status === 'PENDING').length;
    const pendingPromosCount = (db.promoSubmissions || []).filter((p) => p.status === 'UNDER_REVIEW').length;
    const openTicketsCount = (db.tickets || []).filter((t) => t.status === 'Open').length;

    const activeAndUpcomingMatches = db.matches
      .filter((m) => m.status === 'active' || m.status === 'upcoming')
      .sort((a, b) => (a.status === 'active' ? -1 : b.status === 'active' ? 1 : 0))
      .slice(0, 3);

    res.json({
      stats: {
        totalPlayers,
        activePlayers,
        blockedPlayers,
        totalMatches,
        activeMatches,
        upcomingMatches,
        completedMatches,
        totalWalletBalance,
        pendingWithdrawalsCount,
        pendingWithdrawalsAmount,
        pendingDepositsCount,
        pendingPromosCount,
        openTicketsCount,
        maintenanceMode: Boolean(db.appSettings?.maintenanceMode),
      },
      recentMatches: activeAndUpcomingMatches,
      pendingWithdrawals: pendingWithdrawals.slice(0, 3),
    });
  });

  // 3. PLAYER MANAGEMENT
  app.get('/api/admin/players', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const search = String(req.query.search || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all').toLowerCase();

    let list = db.players.map(sanitizePlayer);

    if (statusFilter === 'active' || statusFilter === 'blocked') {
      list = list.filter((p) => p.status === statusFilter);
    }

    if (search) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.uid.toLowerCase().includes(search) ||
          p.email.toLowerCase().includes(search) ||
          p.gameId.toLowerCase().includes(search) ||
          (p.gameName && p.gameName.toLowerCase().includes(search)) ||
          (p.gameUid && p.gameUid.toLowerCase().includes(search))
      );
    }

    res.json({ players: list });
  });

  app.get('/api/admin/players/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const player = db.players.find((p) => p.id === req.params.id || p.uid === req.params.id);
    if (!player) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    const joinedMatches = db.matches
      .filter((m) => m.participants.some((pt) => pt.playerId === player.id))
      .map((m) => {
        const pt = m.participants.find((p) => p.playerId === player.id)!;
        return {
          matchId: m.id,
          matchCode: m.code,
          title: m.title,
          game: m.game,
          scheduledAt: m.scheduledAt,
          status: m.status,
          entryFee: m.entryFee,
          kills: pt.kills,
          rank: pt.rank,
          prizeWon: pt.prizeWon,
        };
      });

    const withdrawals = db.withdrawals.filter((w) => w.playerId === player.id);

    res.json({
      player: {
        ...sanitizePlayer(player),
        joinedMatches,
        withdrawals,
      },
    });
  });

  app.patch('/api/admin/players/:id/status', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const player = db.players.find((p) => p.id === req.params.id);
    if (!player) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    const nextStatus = req.body?.status;
    if (nextStatus !== 'active' && nextStatus !== 'blocked') {
      res.status(400).json({ error: 'Invalid status. Expected "active" or "blocked".' });
      return;
    }

    player.status = nextStatus;
    saveDb(db);

    // If blocked, terminate and revoke any active player sessions immediately
    if (nextStatus === 'blocked') {
      for (const [token, sess] of sessions.entries()) {
        if (sess.userId === player.id) {
          revokedTokens.add(token);
          sessions.delete(token);
        }
      }
    }

    res.json({ player: sanitizePlayer(player) });
  });

  app.post('/api/admin/players/:id/wallet', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const player = db.players.find((p) => p.id === req.params.id);
    if (!player) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    const action = req.body?.action === 'debit' ? 'debit' : 'credit';
    const bucket = req.body?.bucket === 'winning' ? 'winning' : 'wallet';
    const amount = Math.round(Number(req.body?.amount) || 0);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
      res.status(400).json({ error: 'Enter a valid amount between ₹1 and ₹1,00,000.' });
      return;
    }

    if (bucket === 'winning') {
      const currentWin = Math.max(0, Number(player.winningBalance) || 0);
      if (action === 'debit' && currentWin < amount) {
        res.status(400).json({ error: 'Insufficient player winning balance for debit.' });
        return;
      }
      player.winningBalance = action === 'credit' ? currentWin + amount : currentWin - amount;
    } else {
      if (action === 'debit' && player.walletBalance < amount) {
        res.status(400).json({ error: 'Insufficient player wallet balance for debit.' });
        return;
      }
      player.walletBalance = action === 'credit' ? player.walletBalance + amount : player.walletBalance - amount;
    }

    saveDb(db);

    res.json({ player: sanitizePlayer(player) });
  });

  app.post('/api/admin/players', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const gameId = String(req.body?.gameId || '').trim();
    const gameUid = String(req.body?.gameUid || '').trim();
    const password = String(req.body?.password || '');
    const walletBalance = Math.max(0, Math.round(Number(req.body?.walletBalance) || 0));

    if (!name || !email || !email.includes('@') || !gameId) {
      res.status(400).json({ error: 'Name, valid email, and In-Game Name are required.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Player password must be at least 6 characters.' });
      return;
    }

    const admins = db.adminAccounts || (db.adminAccount ? [db.adminAccount] : []);
    if (
      db.players.some((p) => p.email.toLowerCase() === email) ||
      admins.some((a) => a.email.toLowerCase() === email)
    ) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const maxUidNum = db.players.reduce((max, p) => {
      const n = Number(String(p.uid || '').replace(/\D/g, '')) || 0;
      return Math.max(max, n);
    }, 100000);
    const uid = `SB-${maxUidNum + 1}`;
    const nowIso = new Date().toISOString();

    const newPlayer: StoredPlayer = {
      id: `plr-${Date.now()}`,
      uid,
      name,
      email,
      gameId,
      gameName: gameId,
      gameUid: gameUid || uid,
      passwordHash: hash,
      salt,
      role: 'player',
      walletBalance,
      winningBalance: 0,
      totalWinnings: 0,
      matchesPlayed: 0,
      matchesWon: 0,
      totalKills: 0,
      status: 'active',
      createdAt: nowIso,
      lastActiveAt: nowIso,
    };

    db.players.unshift(newPlayer);
    saveDb(db);
    res.status(201).json({ player: sanitizePlayer(newPlayer) });
  });

  // 4. MATCH MANAGEMENT
  app.get('/api/admin/matches', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ matches: db.matches });
  });

  app.post('/api/admin/matches', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const title = String(req.body?.title || '').trim();
    const game = String(req.body?.game || 'None').trim();
    const map = String(req.body?.map || '').trim();
    const format = (['Solo', 'Duo', 'Squad'].includes(req.body?.format) ? req.body.format : 'Squad') as MatchFormat;
    const entryFee = Math.max(0, Number(req.body?.entryFee) || 0);
    const prizePool = Math.max(0, Number(req.body?.prizePool) || 0);
    const perKillPrize = Math.max(0, Number(req.body?.perKillPrize) || 0);
    const maxPlayers = Math.max(2, Math.min(48, Number(req.body?.maxPlayers) || 48));
    const scheduledRaw = req.body?.scheduledAt;
    let scheduledAt = new Date(Date.now() + 3600 * 1000).toISOString();
    if (scheduledRaw !== undefined && String(scheduledRaw).trim() !== '') {
      const parsedDate = new Date(String(scheduledRaw));
      if (Number.isNaN(parsedDate.getTime())) {
        res.status(400).json({ error: 'Invalid scheduled match date/time.' });
        return;
      }
      scheduledAt = parsedDate.toISOString();
    }
    const status = (['upcoming', 'active'].includes(req.body?.status) ? req.body.status : 'upcoming') as MatchStatus;
    const roomId = String(req.body?.roomId || '').trim();
    const roomPassword = String(req.body?.roomPassword || '').trim();
    const categoryId = typeof req.body?.categoryId === 'string' && req.body.categoryId.trim() ? req.body.categoryId.trim() : undefined;
    const rank1Prize = req.body?.rank1Prize !== undefined ? Math.max(0, Number(req.body.rank1Prize) || 0) : undefined;
    const rank2Prize = req.body?.rank2Prize !== undefined ? Math.max(0, Number(req.body.rank2Prize) || 0) : undefined;
    const rank3Prize = req.body?.rank3Prize !== undefined ? Math.max(0, Number(req.body.rank3Prize) || 0) : undefined;
    const rawBannerUrl = String(req.body?.bannerUrl || '').trim();
    if (rawBannerUrl && !isSafeHttpUrl(rawBannerUrl)) {
      res.status(400).json({ error: 'Match banner URL must start with https:// or http://.' });
      return;
    }
    const bannerUrl = rawBannerUrl || undefined;

    if (!title) {
      res.status(400).json({ error: 'Match title is required.' });
      return;
    }

    const maxCodeNum = db.matches.reduce(
      (max, m) => Math.max(max, Number(String(m.code || '').replace(/\D/g, '')) || 0),
      404
    );
    const nextNum = Math.max(maxCodeNum + 1, 405 + db.matches.length);
    const newMatch: StoredMatch = {
      id: `mtc-${Date.now()}`,
      code: `#${nextNum}`,
      title,
      game,
      map,
      format,
      entryFee,
      prizePool,
      perKillPrize,
      maxPlayers,
      scheduledAt,
      status,
      roomId,
      roomPassword,
      publishedToUserPanel: false,
      categoryId,
      rank1Prize,
      rank2Prize,
      rank3Prize,
      bannerUrl,
      participants: [],
    };

    db.matches.unshift(newMatch);
    saveDb(db);

    res.status(201).json({ match: newMatch });
  });

  app.put('/api/admin/matches/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }

    if (req.body?.title !== undefined) {
      const t = String(req.body.title).trim();
      if (!t) {
        res.status(400).json({ error: 'Match title cannot be empty.' });
        return;
      }
      match.title = t;
    }
    if (req.body?.game !== undefined) match.game = String(req.body.game).trim();
    if (req.body?.map !== undefined) match.map = String(req.body.map).trim();
    if (req.body?.format !== undefined && ['Solo', 'Duo', 'Squad'].includes(req.body.format)) {
      match.format = req.body.format as MatchFormat;
    }
    if (req.body?.entryFee !== undefined) match.entryFee = Math.max(0, Number(req.body.entryFee) || 0);
    if (req.body?.prizePool !== undefined) match.prizePool = Math.max(0, Number(req.body.prizePool) || 0);
    if (req.body?.perKillPrize !== undefined) match.perKillPrize = Math.max(0, Number(req.body.perKillPrize) || 0);
    if (req.body?.maxPlayers !== undefined) {
      const nextMaxPlayers = Math.max(2, Math.min(48, Number(req.body.maxPlayers) || 48));
      if (nextMaxPlayers < match.participants.length) {
        res.status(400).json({
          error: `Max players cannot be lower than already joined participants (${match.participants.length}).`,
        });
        return;
      }
      match.maxPlayers = nextMaxPlayers;
    }
    if (req.body?.scheduledAt !== undefined) {
      const parsedDate = new Date(String(req.body.scheduledAt));
      if (Number.isNaN(parsedDate.getTime())) {
        res.status(400).json({ error: 'Invalid scheduled match date/time.' });
        return;
      }
      match.scheduledAt = parsedDate.toISOString();
    }
    if (req.body?.roomId !== undefined) match.roomId = String(req.body.roomId).trim();
    if (req.body?.roomPassword !== undefined) match.roomPassword = String(req.body.roomPassword).trim();
    if (req.body?.categoryId !== undefined) {
      match.categoryId = typeof req.body.categoryId === 'string' && req.body.categoryId.trim() ? req.body.categoryId.trim() : undefined;
    }
    if (req.body?.rank1Prize !== undefined) match.rank1Prize = Math.max(0, Number(req.body.rank1Prize) || 0);
    if (req.body?.rank2Prize !== undefined) match.rank2Prize = Math.max(0, Number(req.body.rank2Prize) || 0);
    if (req.body?.rank3Prize !== undefined) match.rank3Prize = Math.max(0, Number(req.body.rank3Prize) || 0);
    if (req.body?.bannerUrl !== undefined) {
      const rawBannerUrl = String(req.body.bannerUrl || '').trim();
      if (!rawBannerUrl) {
        delete match.bannerUrl;
      } else if (!isSafeHttpUrl(rawBannerUrl)) {
        res.status(400).json({ error: 'Match banner URL must start with https:// or http://.' });
        return;
      } else {
        match.bannerUrl = rawBannerUrl;
      }
    }

    if (
      req.body?.status !== undefined &&
      ['upcoming', 'active', 'completed', 'cancelled'].includes(req.body.status)
    ) {
      const prevStatus = match.status;
      const nextStatus = req.body.status as MatchStatus;
      match.status = nextStatus;

      if (nextStatus !== 'completed') {
        match.publishedToUserPanel = false;
        delete match.publishedAt;
      }

      // If match is cancelled and not yet refunded, refund entry fee to all joined participants
      if (nextStatus === 'cancelled' && prevStatus !== 'completed' && !match.refunded) {
        match.refunded = true;
        if (match.entryFee > 0) {
          for (const pt of match.participants) {
            const plr = db.players.find((p) => p.id === pt.playerId);
            if (plr) {
              plr.walletBalance += match.entryFee;
            }
          }
        }
      }
    }

    if (req.body?.publishedToUserPanel !== undefined) {
      if (match.status === 'completed' && Boolean(req.body.publishedToUserPanel)) {
        match.publishedToUserPanel = true;
        match.publishedAt = match.publishedAt || new Date().toISOString();
      } else {
        match.publishedToUserPanel = false;
        delete match.publishedAt;
      }
    }

    saveDb(db);
    res.json({ match });
  });

  app.delete('/api/admin/matches/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const index = db.matches.findIndex((m) => m.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }

    const match = db.matches[index];
    // Refund joined players if match was upcoming or active and not yet refunded
    if ((match.status === 'upcoming' || match.status === 'active') && !match.refunded && match.entryFee > 0) {
      for (const pt of match.participants) {
        const plr = db.players.find((p) => p.id === pt.playerId);
        if (plr) {
          plr.walletBalance += match.entryFee;
        }
      }
    }

    db.matches.splice(index, 1);
    saveDb(db);
    res.json({ deletedId: req.params.id });
  });

  // Update Match Results & Credit Player Wallets
  app.post('/api/admin/matches/:id/results', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }

    const results: { playerId: string; kills: number; rank: number | null; prizeWon: number }[] = Array.isArray(
      req.body?.results
    )
      ? req.body.results
      : [];

    const markCompleted = req.body?.markCompleted !== false;

    for (const item of results) {
      const participant = match.participants.find((p) => p.playerId === item.playerId);
      if (!participant) continue;

      const prevKills = participant.kills || 0;
      const prevPrize = participant.prizeWon || 0;
      const wasRank1 = participant.rank === 1 && participant.resultUpdated;

      const newKills = Math.max(0, Number(item.kills) || 0);
      const newRank = item.rank !== null && item.rank !== undefined && Number(item.rank) > 0 ? Number(item.rank) : null;
      const newPrize = Math.max(0, Number(item.prizeWon) || 0);

      participant.kills = newKills;
      participant.rank = newRank;
      participant.prizeWon = newPrize;
      participant.resultUpdated = true;

      // Sync delta to player's wallet and stats so repeated edits don't double-credit
      const player = db.players.find((p) => p.id === participant.playerId);
      if (player) {
        const prizeDelta = newPrize - prevPrize;
        const killsDelta = newKills - prevKills;

        player.winningBalance = Math.max(0, (Number(player.winningBalance) || 0) + prizeDelta);
        player.totalWinnings = Math.max(0, player.totalWinnings + prizeDelta);
        player.totalKills = Math.max(0, player.totalKills + killsDelta);

        const isNowRank1 = newRank === 1;
        if (!wasRank1 && isNowRank1) {
          player.matchesWon += 1;
        } else if (wasRank1 && !isNowRank1) {
          player.matchesWon = Math.max(0, player.matchesWon - 1);
        }
      }
    }

    // Determine rank 1 winner or highest prize earner
    const sorted = [...match.participants].sort((a, b) => {
      if (a.rank === 1) return -1;
      if (b.rank === 1) return 1;
      return b.prizeWon - a.prizeWon;
    });

    if (sorted.length > 0 && (sorted[0].rank === 1 || sorted[0].prizeWon > 0)) {
      match.winnerUid = sorted[0].uid;
      match.winnerName = sorted[0].playerName;
    }

    if (markCompleted) {
      match.status = 'completed';
      if (req.body?.publishToUserPanel === true) {
        match.publishedToUserPanel = true;
        match.publishedAt = new Date().toISOString();
      } else if (req.body?.publishToUserPanel === false) {
        match.publishedToUserPanel = false;
        delete match.publishedAt;
      }
    }

    saveDb(db);
    res.json({ match });
  });

  // Publish / Unpublish a Completed Match to User Panel
  app.patch('/api/admin/matches/:id/publish', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }

    const shouldPublish = req.body?.published !== undefined ? Boolean(req.body.published) : !match.publishedToUserPanel;

    if (shouldPublish && match.status !== 'completed') {
      res.status(400).json({ error: 'Only completed matches can be published to the User Panel.' });
      return;
    }

    match.publishedToUserPanel = shouldPublish;
    if (shouldPublish) {
      match.publishedAt = new Date().toISOString();
    } else {
      delete match.publishedAt;
    }

    saveDb(db);
    res.json({ match });
  });

  // 5. WITHDRAWAL MANAGEMENT
  app.get('/api/admin/withdrawals', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const statusFilter = String(req.query.status || 'all').toLowerCase();
    let list = [...db.withdrawals];
    if (['pending', 'approved', 'rejected'].includes(statusFilter)) {
      list = list.filter((w) => w.status === statusFilter);
    }
    res.json({ withdrawals: list });
  });

  app.patch('/api/admin/withdrawals/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const withdrawal = db.withdrawals.find((w) => w.id === req.params.id);
    if (!withdrawal) {
      res.status(404).json({ error: 'Withdrawal request not found.' });
      return;
    }

    if (withdrawal.status !== 'pending') {
      res.status(400).json({ error: `This withdrawal request has already been ${withdrawal.status}.` });
      return;
    }

    const nextStatus = req.body?.status;
    if (nextStatus !== 'approved' && nextStatus !== 'rejected') {
      res.status(400).json({ error: 'Invalid status. Expected "approved" or "rejected".' });
      return;
    }

    const adminNote = String(req.body?.adminNote || '').trim();
    withdrawal.status = nextStatus;
    withdrawal.processedAt = new Date().toISOString();
    if (adminNote) {
      withdrawal.adminNote = adminNote;
    } else {
      withdrawal.adminNote =
        nextStatus === 'approved'
          ? 'Approved and payout dispatched by Admin'
          : 'Rejected by Admin; funds returned to player winning balance';
    }

    // If rejected, refund the reserved amount back to the player's withdrawable winning balance
    if (nextStatus === 'rejected') {
      const player = db.players.find((p) => p.id === withdrawal.playerId);
      if (player) {
        player.winningBalance = Math.max(0, Number(player.winningBalance) || 0) + withdrawal.amount;
      }
    }

    saveDb(db);
    res.json({ withdrawal });
  });

  // 6. DEPOSIT UTR VERIFICATION & PAYMENT REQUESTS (Automatic & Manual)
  app.get('/api/admin/deposits', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const autoVerifyDeposits = db.appSettings?.autoVerifyDeposits === true;
    let autoVerifySummary = { processed: 0, approvedCount: 0, rejectedCount: 0 };
    if (autoVerifyDeposits) {
      autoVerifySummary = runAutoVerifyPendingDeposits(db);
    }
    const allDeposits = [...(db.deposits || [])];
    const statusFilter = String(req.query.status || 'all').toUpperCase();
    const search = String(req.query.search || '').trim().toLowerCase();

    let list = allDeposits;
    if (['PENDING', 'SUCCESS', 'REJECTED'].includes(statusFilter)) {
      list = list.filter((d) => d.status === statusFilter);
    }
    if (search) {
      list = list.filter(
        (d) =>
          d.playerName.toLowerCase().includes(search) ||
          d.playerUid.toLowerCase().includes(search) ||
          d.utrRef.toLowerCase().includes(search) ||
          d.code.toLowerCase().includes(search)
      );
    }

    const totalRequests = allDeposits.length;
    const pendingCount = allDeposits.filter((d) => d.status === 'PENDING').length;
    const approvedCount = allDeposits.filter((d) => d.status === 'SUCCESS').length;
    const rejectedCount = allDeposits.filter((d) => d.status === 'REJECTED').length;
    const totalCoinsCredited = allDeposits
      .filter((d) => d.status === 'SUCCESS')
      .reduce((sum, d) => sum + (Number(d.coinsCredited ?? d.coinAmount ?? d.amount) || 0), 0);

    res.json({
      deposits: list,
      autoVerifyDeposits,
      autoVerifySummary,
      stats: {
        totalRequests,
        pendingCount,
        approvedCount,
        rejectedCount,
        totalCoinsCredited,
      },
    });
  });

  app.post('/api/admin/deposits/auto-verify', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    const summary = runAutoVerifyPendingDeposits(db);
    res.json({
      ...summary,
      deposits: db.deposits || [],
      autoVerifyDeposits: db.appSettings?.autoVerifyDeposits === true,
    });
  });

  app.patch('/api/admin/deposits/auto-verify-config', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const enabled = Boolean(req.body?.enabled);
    if (!db.appSettings) {
      db.appSettings = createInitialSeedData().appSettings!;
    }
    db.appSettings.autoVerifyDeposits = enabled;
    let summary = { processed: 0, approvedCount: 0, rejectedCount: 0 };
    if (enabled) {
      summary = runAutoVerifyPendingDeposits(db);
    }
    saveDb(db);
    res.json({
      autoVerifyDeposits: enabled,
      summary,
      deposits: db.deposits || [],
    });
  });

  // Admin test/manual deposit request creator (for testing Add Coins -> Pay Now -> UTR submission)
  app.post('/api/admin/deposits/test-request', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const deposits = db.deposits || [];
    const targetPlayer =
      db.players.find((p) => p.id === req.body?.playerId || p.uid === req.body?.playerUid) ||
      db.players.find((p) => p.status === 'active');

    if (!targetPlayer) {
      res.status(404).json({ error: 'No active player found for test payment request.' });
      return;
    }

    const coinAmount = Math.max(1, Math.floor(Number(req.body?.coinAmount) || 100));
    const amount = Math.max(1, Number(req.body?.amount) || 10);
    const utrRef = String(req.body?.utrRef || '').replace(/\s+/g, '');
    const method = String(req.body?.method || 'UPI QR').trim() || 'UPI QR';
    const screenshotDataUrl = req.body?.screenshotDataUrl;

    if (!utrRef || utrRef.length < 6) {
      res.status(400).json({ error: 'Valid UTR / Transaction ID (min 6 characters) is required.' });
      return;
    }

    const duplicate = deposits.some(
      (d) =>
        (d.status === 'PENDING' || d.status === 'SUCCESS') &&
        String(d.utrRef || '').replace(/\s+/g, '') === utrRef
    );
    if (duplicate) {
      res.status(409).json({ error: 'This UTR / Transaction ID has already been submitted or credited.' });
      return;
    }

    if (screenshotDataUrl && !isSafeImageSource(screenshotDataUrl)) {
      res.status(400).json({ error: 'Invalid screenshot format. Please upload JPG, PNG, or WEBP.' });
      return;
    }

    const newDeposit: StoredDeposit = {
      id: `dep-${Date.now()}`,
      code: `DEP-${5500 + deposits.length + 1}`,
      playerId: targetPlayer.id,
      playerUid: targetPlayer.uid,
      playerName: targetPlayer.name,
      amount,
      coinAmount,
      method,
      utrRef,
      screenshotDataUrl: screenshotDataUrl ? String(screenshotDataUrl).trim() : undefined,
      status: 'PENDING',
      requestedAt: new Date().toISOString(),
    };

    db.deposits = [newDeposit, ...deposits];
    saveDb(db);
    res.status(201).json({ deposit: newDeposit });
  });

  app.patch('/api/admin/deposits/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const deposits = db.deposits || [];
    const deposit = deposits.find((d) => d.id === req.params.id);
    if (!deposit) {
      res.status(404).json({ error: 'Deposit request not found.' });
      return;
    }
    if (deposit.status !== 'PENDING' || deposit.creditedAt) {
      res.status(400).json({ error: `This deposit request has already been ${deposit.status}.` });
      return;
    }

    const nextStatus = req.body?.status === 'SUCCESS' ? 'SUCCESS' : req.body?.status === 'REJECTED' ? 'REJECTED' : null;
    if (!nextStatus) {
      res.status(400).json({ error: 'Invalid status. Expected "SUCCESS" or "REJECTED".' });
      return;
    }

    const normalizedUtr = String(deposit.utrRef || '').replace(/\s+/g, '');
    if (nextStatus === 'SUCCESS') {
      const duplicateApproved = deposits.some(
        (other) =>
          other.id !== deposit.id &&
          other.status === 'SUCCESS' &&
          String(other.utrRef || '').replace(/\s+/g, '') === normalizedUtr
      );
      if (duplicateApproved) {
        res.status(409).json({
          error: `Duplicate UTR blocked: UTR ${deposit.utrRef} has already been approved and credited.`,
        });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const rejectionReason = String(req.body?.rejectionReason || '').trim();
    const note = String(req.body?.adminNote || '').trim();

    deposit.status = nextStatus;
    deposit.processedAt = nowIso;

    if (nextStatus === 'SUCCESS') {
      const coinsToCredit = deposit.coinAmount && deposit.coinAmount > 0 ? deposit.coinAmount : deposit.amount;
      const player = db.players.find((p) => p.id === deposit.playerId);
      if (!player) {
        res.status(404).json({ error: 'Associated player account not found.' });
        return;
      }
      deposit.creditedAt = nowIso;
      deposit.coinsCredited = coinsToCredit;
      deposit.adminNote = note || `UTR verified and ${coinsToCredit} coins credited by Admin`;
      player.walletBalance += coinsToCredit;
    } else {
      deposit.rejectionReason = rejectionReason || note || 'UTR mismatch or payment not received';
      deposit.adminNote = deposit.rejectionReason;
    }

    saveDb(db);
    res.json({ deposit });
  });

  // 6B. ADMIN PAYMENT SETTINGS (QR Code, UPI ID, Limits, Toggles, Instructions)
  app.get('/api/admin/payment-settings', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ paymentSettings: db.paymentSettings });
  });

  app.put('/api/admin/payment-settings', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const current = db.paymentSettings || createInitialSeedData().paymentSettings!;

    let nextQr = current.qrImageDataUrl;
    if (req.body?.qrImageDataUrl !== undefined) {
      const rawQr = String(req.body.qrImageDataUrl || '').trim();
      if (!rawQr) {
        nextQr = undefined;
      } else if (!isSafeImageSource(rawQr)) {
        res.status(400).json({ error: 'QR image must be a valid JPG, PNG, WEBP image or https:// URL.' });
        return;
      } else {
        nextQr = rawQr;
      }
    }

    const minAddCoins = Math.max(1, Math.floor(Number(req.body?.minAddCoins ?? current.minAddCoins) || 1));
    const maxAddCoins = Math.max(
      minAddCoins,
      Math.floor(Number(req.body?.maxAddCoins ?? current.maxAddCoins) || minAddCoins)
    );
    const coinsPerRupee = Math.max(1, Number(req.body?.coinsPerRupee ?? current.coinsPerRupee) || 1);

    const upiId = String(req.body?.upiId ?? current.upiId).trim() || current.upiId;
    const merchantName = String(req.body?.merchantName ?? current.merchantName).trim() || current.merchantName;

    const next: PaymentSettings = {
      upiEnabled: typeof req.body?.upiEnabled === 'boolean' ? req.body.upiEnabled : current.upiEnabled,
      upiId,
      merchantName,
      qrImageDataUrl: nextQr,
      pageTitle: String(req.body?.pageTitle ?? current.pageTitle).trim() || current.pageTitle,
      pageSubtitle: String(req.body?.pageSubtitle ?? current.pageSubtitle).trim() || current.pageSubtitle,
      paymentInstructions:
        String(req.body?.paymentInstructions ?? current.paymentInstructions).trim() || current.paymentInstructions,
      confirmationInstructions:
        String(req.body?.confirmationInstructions ?? current.confirmationInstructions).trim() ||
        current.confirmationInstructions,
      supportContact:
        String(req.body?.supportContact ?? current.supportContact).trim() || current.supportContact,
      minAddCoins,
      maxAddCoins,
      coinsPerRupee,
      showQrCode: typeof req.body?.showQrCode === 'boolean' ? req.body.showQrCode : current.showQrCode,
      showPayNowButton:
        typeof req.body?.showPayNowButton === 'boolean' ? req.body.showPayNowButton : current.showPayNowButton,
      showDownloadQrButton:
        typeof req.body?.showDownloadQrButton === 'boolean'
          ? req.body.showDownloadQrButton
          : current.showDownloadQrButton,
      updatedAt: new Date().toISOString(),
    };

    db.paymentSettings = next;
    if (db.appSettings) {
      db.appSettings.merchantUpiId = next.upiId;
      db.appSettings.upiLabel = next.merchantName;
    }
    saveDb(db);
    res.json({ paymentSettings: next });
  });

  app.get('/api/payment-settings', (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ paymentSettings: db.paymentSettings });
  });

  // 7. USER PANEL APP CONTROL SETTINGS (UPI, Maintenance, Registrations, Support, Bonuses)
  app.get('/api/admin/settings', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ settings: db.appSettings });
  });

  app.put('/api/admin/settings', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const current = db.appSettings!;
    const nextTelegram = String(req.body?.supportTelegram ?? current.supportTelegram).trim();
    if (nextTelegram && !isSafeHttpUrl(nextTelegram)) {
      res.status(400).json({ error: 'Support Telegram link must start with https:// or http://' });
      return;
    }

    const nextMinWd =
      req.body?.minWithdrawal !== undefined
        ? Math.max(1, Number(req.body.minWithdrawal) || 1)
        : current.minWithdrawal || 20;
    const nextMaxWd = Math.max(
      nextMinWd,
      req.body?.maxWithdrawal !== undefined
        ? Number(req.body.maxWithdrawal) || nextMinWd
        : current.maxWithdrawal ?? 10000
    );

    const next: AppControlSettings = {
      maintenanceMode:
        typeof req.body?.maintenanceMode === 'boolean' ? req.body.maintenanceMode : current.maintenanceMode,
      registrationsEnabled:
        typeof req.body?.registrationsEnabled === 'boolean'
          ? req.body.registrationsEnabled
          : current.registrationsEnabled,
      minWithdrawal: nextMinWd,
      maxWithdrawal: nextMaxWd,
      merchantUpiId: String(req.body?.merchantUpiId ?? current.merchantUpiId).trim() || current.merchantUpiId,
      upiLabel: String(req.body?.upiLabel ?? current.upiLabel).trim() || current.upiLabel,
      supportEmail: String(req.body?.supportEmail ?? current.supportEmail).trim() || current.supportEmail,
      supportTelegram: nextTelegram || current.supportTelegram,
      referralFriendBonus: Math.max(0, Number(req.body?.referralFriendBonus ?? current.referralFriendBonus) || 0),
      referralOwnerBonus: Math.max(0, Number(req.body?.referralOwnerBonus ?? current.referralOwnerBonus) || 0),
      promoChallengeReward: Math.max(0, Number(req.body?.promoChallengeReward ?? current.promoChallengeReward) || 0),
      autoVerifyDeposits:
        typeof req.body?.autoVerifyDeposits === 'boolean'
          ? req.body.autoVerifyDeposits
          : current.autoVerifyDeposits ?? false,
    };

    db.appSettings = next;
    if (db.paymentSettings) {
      db.paymentSettings.upiId = next.merchantUpiId;
      db.paymentSettings.merchantName = next.upiLabel;
      db.paymentSettings.updatedAt = new Date().toISOString();
    }
    saveDb(db);
    res.json({ settings: next });
  });

  // 8. HERO BANNERS MANAGEMENT
  app.get('/api/admin/banners', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ banners: db.banners || [] });
  });

  app.post('/api/admin/banners', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const imageUrl = String(req.body?.imageUrl || '').trim();
    if (!isSafeHttpUrl(imageUrl)) {
      res.status(400).json({ error: 'Valid banner image https:// URL is required.' });
      return;
    }
    const item: BannerItem = {
      id: `bnr-${Date.now()}`,
      imageUrl,
      badgeText: String(req.body?.badgeText || '').trim() || undefined,
      title: String(req.body?.title || '').trim() || undefined,
      subtitle: String(req.body?.subtitle || '').trim() || undefined,
      targetMatchId: String(req.body?.targetMatchId || '').trim() || undefined,
      active: req.body?.active !== false,
    };
    db.banners = [item, ...(db.banners || [])];
    saveDb(db);
    res.status(201).json({ banner: item });
  });

  app.patch('/api/admin/banners/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const banner = (db.banners || []).find((b) => b.id === req.params.id);
    if (!banner) {
      res.status(404).json({ error: 'Banner not found.' });
      return;
    }
    if (req.body?.imageUrl !== undefined) {
      if (!isSafeHttpUrl(req.body.imageUrl)) {
        res.status(400).json({ error: 'Banner image URL must be a valid https:// or http:// URL.' });
        return;
      }
      banner.imageUrl = String(req.body.imageUrl).trim();
    }
    if (req.body?.badgeText !== undefined) banner.badgeText = String(req.body.badgeText).trim() || undefined;
    if (req.body?.title !== undefined) banner.title = String(req.body.title).trim() || undefined;
    if (req.body?.subtitle !== undefined) banner.subtitle = String(req.body.subtitle).trim() || undefined;
    if (req.body?.targetMatchId !== undefined) banner.targetMatchId = String(req.body.targetMatchId).trim() || undefined;
    if (typeof req.body?.active === 'boolean') banner.active = req.body.active;
    saveDb(db);
    res.json({ banner });
  });

  app.delete('/api/admin/banners/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    db.banners = (db.banners || []).filter((b) => b.id !== req.params.id);
    saveDb(db);
    res.json({ deletedId: req.params.id });
  });

  // 9. TOURNAMENT CATEGORIES MANAGEMENT
  app.get('/api/admin/categories', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ categories: db.categories || [] });
  });

  app.post('/api/admin/categories', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const title = String(req.body?.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Category title is required.' });
      return;
    }
    const slug =
      String(req.body?.slug || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-') ||
      title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const artVariant = (['battle', 'headshot', 'yellow', 'promo'].includes(req.body?.artVariant)
      ? req.body.artVariant
      : 'battle') as TournamentCategory['artVariant'];

    const rawBannerUrl = String(req.body?.bannerUrl || '').trim();
    if (rawBannerUrl && !isSafeHttpUrl(rawBannerUrl)) {
      res.status(400).json({ error: 'Category banner URL must start with https:// or http://' });
      return;
    }

    const item: TournamentCategory = {
      id: `cat-${Date.now()}`,
      slug,
      title: title.toUpperCase(),
      shortTag: String(req.body?.shortTag || 'Custom Room').trim(),
      accentGradient:
        String(req.body?.accentGradient || '').trim() || 'from-amber-500/80 via-orange-600/60 to-zinc-950',
      artVariant,
      badgeLabel: String(req.body?.badgeLabel || 'FREE FIRE INDIA').trim().toUpperCase(),
      isPrivateContest: Boolean(req.body?.isPrivateContest),
      bannerUrl: rawBannerUrl || undefined,
    };
    db.categories = [...(db.categories || []), item];
    saveDb(db);
    res.status(201).json({ category: item });
  });

  app.put('/api/admin/categories/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const cat = (db.categories || []).find((c) => c.id === req.params.id);
    if (!cat) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    if (req.body?.title !== undefined) {
      const t = String(req.body.title).trim();
      if (!t) {
        res.status(400).json({ error: 'Category title cannot be empty.' });
        return;
      }
      cat.title = t.toUpperCase();
    }
    if (req.body?.shortTag !== undefined) cat.shortTag = String(req.body.shortTag).trim();
    if (req.body?.badgeLabel !== undefined) cat.badgeLabel = String(req.body.badgeLabel).trim().toUpperCase();
    if (req.body?.accentGradient !== undefined) cat.accentGradient = String(req.body.accentGradient).trim();
    if (['battle', 'headshot', 'yellow', 'promo'].includes(req.body?.artVariant)) {
      cat.artVariant = req.body.artVariant;
    }
    if (typeof req.body?.isPrivateContest === 'boolean') cat.isPrivateContest = req.body.isPrivateContest;
    if (req.body?.bannerUrl !== undefined) {
      const rawBannerUrl = String(req.body.bannerUrl || '').trim();
      if (!rawBannerUrl) {
        delete cat.bannerUrl;
      } else if (!isSafeHttpUrl(rawBannerUrl)) {
        res.status(400).json({ error: 'Category banner URL must start with https:// or http://' });
        return;
      } else {
        cat.bannerUrl = rawBannerUrl;
      }
    }
    saveDb(db);
    res.json({ category: cat });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    db.categories = (db.categories || []).filter((c) => c.id !== req.params.id);
    saveDb(db);
    res.json({ deletedId: req.params.id });
  });

  // 10. ANNOUNCEMENTS & NOTICE MARQUEE MANAGEMENT
  app.get('/api/admin/announcements', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ announcements: db.announcements || [] });
  });

  app.post('/api/admin/announcements', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    if (!title || !body) {
      res.status(400).json({ error: 'Announcement title and message are required.' });
      return;
    }
    const pinned = Boolean(req.body?.pinned);
    const item: AnnouncementItem = {
      id: `ann-${Date.now()}`,
      title,
      body,
      category: String(req.body?.category || 'General').trim(),
      date: new Date().toISOString().slice(0, 10),
      pinned,
    };
    db.announcements = [item, ...(db.announcements || [])];
    saveDb(db);
    res.status(201).json({ announcement: item });
  });

  app.patch('/api/admin/announcements/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const item = (db.announcements || []).find((a) => a.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    if (req.body?.title !== undefined) item.title = String(req.body.title).trim() || item.title;
    if (req.body?.body !== undefined) item.body = String(req.body.body).trim() || item.body;
    if (req.body?.category !== undefined) item.category = String(req.body.category).trim();
    if (typeof req.body?.pinned === 'boolean') item.pinned = req.body.pinned;
    saveDb(db);
    res.json({ announcement: item });
  });

  app.delete('/api/admin/announcements/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    db.announcements = (db.announcements || []).filter((a) => a.id !== req.params.id);
    saveDb(db);
    res.json({ deletedId: req.params.id });
  });

  // 11. PUSH NOTIFICATIONS MANAGEMENT
  app.get('/api/admin/notifications', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ notifications: db.notifications || [] });
  });

  app.post('/api/admin/notifications', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    const targetUserId = String(req.body?.targetUserId || '').trim() || undefined;
    if (!title || !body) {
      res.status(400).json({ error: 'Notification title and message are required.' });
      return;
    }
    const item: AppNotification = {
      id: `notif-${Date.now()}`,
      title,
      body,
      targetUserId,
      createdAt: new Date().toISOString(),
    };
    db.notifications = [item, ...(db.notifications || [])];
    saveDb(db);
    res.status(201).json({ notification: item });
  });

  app.delete('/api/admin/notifications/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    db.notifications = (db.notifications || []).filter((n) => n.id !== req.params.id);
    saveDb(db);
    res.json({ deletedId: req.params.id });
  });

  // 12. YT SHORTS PROMO SUBMISSIONS
  app.get('/api/admin/promos', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ promos: db.promoSubmissions || [] });
  });

  app.patch('/api/admin/promos/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const promo = (db.promoSubmissions || []).find((p) => p.id === req.params.id);
    if (!promo) {
      res.status(404).json({ error: 'Promo submission not found.' });
      return;
    }
    const nextStatus = req.body?.status === 'APPROVED' ? 'APPROVED' : req.body?.status === 'REJECTED' ? 'REJECTED' : null;
    if (!nextStatus) {
      res.status(400).json({ error: 'Invalid status. Expected "APPROVED" or "REJECTED".' });
      return;
    }
    if (promo.status === 'APPROVED' && nextStatus === 'APPROVED') {
      res.status(400).json({ error: 'Promo submission is already approved.' });
      return;
    }

    const rewardAmount =
      nextStatus === 'APPROVED'
        ? Math.max(0, Number(req.body?.rewardAmount ?? db.appSettings?.promoChallengeReward ?? 250) || 0)
        : 0;

    promo.status = nextStatus;
    promo.rewardAmount = rewardAmount;
    promo.adminNote = String(req.body?.adminNote || '').trim() || undefined;

    if (nextStatus === 'APPROVED' && rewardAmount > 0) {
      const player = db.players.find((p) => p.id === promo.userId || p.uid === promo.userId);
      if (player) {
        player.walletBalance += rewardAmount;
      }
    }

    saveDb(db);
    res.json({ promo });
  });

  // 13. CUSTOMER SUPPORT TICKETS
  app.get('/api/admin/tickets', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ tickets: db.tickets || [] });
  });

  app.patch('/api/admin/tickets/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    const ticket = (db.tickets || []).find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }
    if (req.body?.adminReply !== undefined) {
      ticket.adminReply = String(req.body.adminReply).trim();
    }
    if (req.body?.status === 'Open' || req.body?.status === 'Resolved') {
      ticket.status = req.body.status;
    }
    ticket.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ ticket });
  });

  // 14. PLAYER FEEDBACK MODERATION
  app.get('/api/admin/feedbacks', requireAdmin, (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ feedbacks: db.feedbacks || [] });
  });

  app.delete('/api/admin/feedbacks/:id', requireAdmin, (req: Request, res: Response) => {
    const db = loadDb();
    db.feedbacks = (db.feedbacks || []).filter((f) => f.id !== req.params.id);
    saveDb(db);
    res.json({ deletedId: req.params.id });
  });

  // ============================================================================
  // SEPARATE PLAYER PANEL & USER PANEL BOOTSTRAP ROUTES
  // ============================================================================

  app.get('/api/bootstrap', (req: Request, res: Response) => {
    const db = loadDb();
    const session = getSessionFromHeader(req);
    const currentPlayerId = session?.role === 'player' ? session.userId : null;
    const currentPlayerUid = session?.role === 'player' ? session.uid : null;

    const leaderboard = [...db.players]
      .filter((p) => p.status === 'active')
      .sort((a, b) => b.totalWinnings - a.totalWinnings)
      .slice(0, 20)
      .map((p, idx) => ({
        rank: idx + 1,
        username: p.gameId || p.name,
        matches: p.matchesPlayed,
        kills: p.totalKills,
        winnings: p.totalWinnings,
        tier: idx < 2 ? 'Grandmaster' : idx < 5 ? 'Heroic' : 'Diamond',
      }));

    const publicMatches = db.matches
      .filter((m) => m.status === 'upcoming' || m.status === 'active' || (m.status === 'completed' && m.publishedToUserPanel === true))
      .map((m) => {
        const isJoined = currentPlayerId ? m.participants.some((pt) => pt.playerId === currentPlayerId) : false;
        return {
          ...m,
          roomId: isJoined ? m.roomId : '••••••• (Join to Reveal)',
          roomPassword: isJoined ? m.roomPassword : '•••••••',
        };
      });

    const recentWithdrawals = db.withdrawals
      .filter((w) => w.status === 'approved')
      .slice(0, 10)
      .map((w) => ({
        id: w.id,
        username: w.playerName,
        amount: w.amount,
        verified: true,
        timeAgo: 'Verified',
        createdAt: w.processedAt || w.requestedAt,
      }));

    const notifications = (db.notifications || []).filter(
      (n) => !n.targetUserId || n.targetUserId === currentPlayerId || n.targetUserId === currentPlayerUid
    );

    res.json({
      categories: db.categories || [],
      matches: publicMatches,
      leaderboard,
      feedbacks: db.feedbacks || [],
      recentWithdrawals,
      announcements: db.announcements || [],
      banners: (db.banners || []).filter((b) => b.active),
      notifications,
      appSettings: db.appSettings,
      paymentSettings: db.paymentSettings,
    });
  });

  app.get('/api/player/overview', (req: Request, res: Response) => {
    const db = loadDb();
    const session = getSessionFromHeader(req);
    let currentPlayer = null;
    let myWithdrawals: StoredWithdrawal[] = [];
    let myDeposits: StoredDeposit[] = [];

    if (session && session.role === 'player') {
      const found = db.players.find((p) => p.id === session.userId);
      if (found && found.status === 'active') {
        currentPlayer = sanitizePlayer(found);
        myWithdrawals = db.withdrawals.filter((w) => w.playerId === found.id);
        myDeposits = (db.deposits || []).filter((d) => d.playerId === found.id);
      }
    }

    const leaderboard = [...db.players]
      .filter((p) => p.status === 'active')
      .sort((a, b) => b.totalWinnings - a.totalWinnings)
      .map((p, idx) => ({
        rank: idx + 1,
        uid: p.uid,
        name: p.name,
        gameId: p.gameId,
        matchesWon: p.matchesWon,
        totalKills: p.totalKills,
        totalWinnings: p.totalWinnings,
      }));

    // Show upcoming/active matches and ONLY completed matches published to User Panel
    // Hide private room credentials unless the player has joined the match
    const publicMatches = db.matches
      .filter((m) => m.status === 'upcoming' || m.status === 'active' || (m.status === 'completed' && m.publishedToUserPanel === true))
      .map((m) => {
        const isJoined = currentPlayer ? m.participants.some((pt) => pt.playerId === currentPlayer.id) : false;
        return {
          ...m,
          roomId: isJoined ? m.roomId : '••••••• (Join to Reveal)',
          roomPassword: isJoined ? m.roomPassword : '•••••••',
        };
      });

    res.json({
      player: currentPlayer,
      matches: publicMatches,
      leaderboard,
      withdrawals: myWithdrawals,
      deposits: myDeposits,
      appSettings: db.appSettings,
      paymentSettings: db.paymentSettings,
      categories: db.categories || [],
      banners: (db.banners || []).filter((b) => b.active),
      announcements: db.announcements || [],
      feedbacks: db.feedbacks || [],
      notifications: (db.notifications || []).filter(
        (n) => !n.targetUserId || (currentPlayer && (n.targetUserId === currentPlayer.id || n.targetUserId === currentPlayer.uid))
      ),
    });
  });

  app.post('/api/player/login', (req: Request, res: Response) => {
    const db = loadDb();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const player = db.players.find((p) => p.email.toLowerCase() === email);
    if (!player || !verifyPassword(password, player.passwordHash, player.salt)) {
      res.status(401).json({ error: 'Invalid player email or password.' });
      return;
    }

    if (player.status === 'blocked') {
      res.status(403).json({
        error: 'Account Blocked: Your account has been suspended by a SkillBattle administrator.',
      });
      return;
    }

    player.lastActiveAt = new Date().toISOString();
    saveDb(db);

    const sessionPayload: Omit<ActiveSession, 'token'> = {
      userId: player.id,
      uid: player.uid,
      name: player.name,
      email: player.email,
      role: 'player',
      createdAt: Date.now(),
    };
    const token = createSignedSessionToken(sessionPayload);
    sessions.set(token, { token, ...sessionPayload });

    res.json({
      token,
      user: {
        id: player.id,
        uid: player.uid,
        name: player.name,
        email: player.email,
        role: 'player',
      },
      player: sanitizePlayer(player),
    });
  });

  app.post('/api/player/register', (req: Request, res: Response) => {
    const db = loadDb();
    if (db.appSettings?.maintenanceMode) {
      res.status(503).json({ error: 'App is currently under maintenance. Please try again shortly.' });
      return;
    }
    if (db.appSettings && db.appSettings.registrationsEnabled === false) {
      res.status(403).json({ error: 'New player registrations are temporarily paused by Admin.' });
      return;
    }
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const gameId = String(req.body?.gameId || '').trim();
    const password = String(req.body?.password || '');

    if (!name || !email || !gameId || password.length < 6) {
      res.status(400).json({ error: 'Name, email, in-game ID, and a password (min 6 chars) are required.' });
      return;
    }

    const admins = db.adminAccounts || (db.adminAccount ? [db.adminAccount] : []);
    if (
      db.players.some((p) => p.email.toLowerCase() === email) ||
      admins.some((a) => a.email.toLowerCase() === email)
    ) {
      res.status(400).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const maxUidNum = db.players.reduce((max, p) => {
      const n = Number(String(p.uid || '').replace(/\D/g, '')) || 0;
      return Math.max(max, n);
    }, 104820);
    const nextUidNum = maxUidNum + 1;
    const newPlayer: StoredPlayer = {
      id: `plr-${Date.now()}`,
      uid: `SB-${nextUidNum}`,
      name,
      email,
      gameId,
      passwordHash: hash,
      salt,
      role: 'player',
      walletBalance: 500, // Starter signup wallet balance (non-withdrawable)
      winningBalance: 0,
      totalWinnings: 0,
      matchesPlayed: 0,
      matchesWon: 0,
      totalKills: 0,
      status: 'active',
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    };

    db.players.unshift(newPlayer);
    saveDb(db);

    const sessionPayload: Omit<ActiveSession, 'token'> = {
      userId: newPlayer.id,
      uid: newPlayer.uid,
      name: newPlayer.name,
      email: newPlayer.email,
      role: 'player',
      createdAt: Date.now(),
    };
    const token = createSignedSessionToken(sessionPayload);
    sessions.set(token, { token, ...sessionPayload });

    res.status(201).json({
      token,
      user: {
        id: newPlayer.id,
        uid: newPlayer.uid,
        name: newPlayer.name,
        email: newPlayer.email,
        role: 'player',
      },
      player: sanitizePlayer(newPlayer),
    });
  });

  app.post('/api/player/matches/:id/join', requirePlayer, (req: Request, res: Response) => {
    const db = loadDb();
    if (db.appSettings?.maintenanceMode) {
      res.status(503).json({ error: 'App is currently under maintenance. Match joins are paused.' });
      return;
    }
    const session = (req as Request & { playerSession: ActiveSession }).playerSession;
    const player = db.players.find((p) => p.id === session.userId);
    const match = db.matches.find((m) => m.id === req.params.id);

    if (!player || !match) {
      res.status(404).json({ error: 'Match or player not found.' });
      return;
    }

    if (match.status !== 'upcoming' && match.status !== 'active') {
      res.status(400).json({ error: 'This match is closed for registration.' });
      return;
    }

    if (match.participants.some((pt) => pt.playerId === player.id)) {
      res.status(400).json({ error: 'You have already joined this match.' });
      return;
    }

    if (match.participants.length >= match.maxPlayers) {
      res.status(400).json({ error: 'Match lobby is full.' });
      return;
    }

    const walletBal = Math.max(0, Number(player.walletBalance) || 0);
    const winBal = Math.max(0, Number(player.winningBalance) || 0);
    if (walletBal + winBal < match.entryFee) {
      res.status(400).json({ error: 'Insufficient balance to cover the match entry fee.' });
      return;
    }

    const fromWallet = Math.min(walletBal, match.entryFee);
    const fromWinning = match.entryFee - fromWallet;
    player.walletBalance = walletBal - fromWallet;
    player.winningBalance = winBal - fromWinning;
    player.matchesPlayed += 1;
    match.participants.push({
      playerId: player.id,
      uid: player.uid,
      playerName: player.name,
      gameId: player.gameId,
      joinedAt: new Date().toISOString(),
      kills: 0,
      rank: null,
      prizeWon: 0,
    });

    saveDb(db);
    res.json({ player: sanitizePlayer(player), match });
  });

  app.post('/api/player/withdrawals', requirePlayer, (req: Request, res: Response) => {
    const db = loadDb();
    if (db.appSettings?.maintenanceMode) {
      res.status(503).json({ error: 'App is currently under maintenance. Withdrawals are paused.' });
      return;
    }
    const session = (req as Request & { playerSession: ActiveSession }).playerSession;
    const player = db.players.find((p) => p.id === session.userId);
    if (!player) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    const minWd = Math.max(1, db.appSettings?.minWithdrawal ?? 20);
    const maxWd = Math.max(minWd, db.appSettings?.maxWithdrawal ?? 10000);
    const amount = Math.floor(Number(req.body?.amount) || 0);
    const method = req.body?.method === 'Bank Transfer' ? 'Bank Transfer' : 'UPI';
    const destination = String(req.body?.destination || '').trim();

    if (amount < minWd) {
      res.status(400).json({ error: `Minimum winning withdrawal limit is ₹${minWd}.` });
      return;
    }
    if (amount > maxWd) {
      res.status(400).json({ error: `Maximum winning withdrawal limit is ₹${maxWd} per request.` });
      return;
    }
    if (!destination) {
      res.status(400).json({ error: 'Please provide your UPI ID or bank account details.' });
      return;
    }
    const winningBal = Math.max(0, Number(player.winningBalance) || 0);
    if (winningBal < amount) {
      res.status(400).json({
        error: `Only Winning Money can be withdrawn (Wallet Money ₹${player.walletBalance} is non-withdrawable). Available Winning Balance: ₹${winningBal}.`,
      });
      return;
    }

    player.winningBalance = winningBal - amount;
    const newWd: StoredWithdrawal = {
      id: `wd-${Date.now()}`,
      code: `WD-${8800 + db.withdrawals.length + 1}`,
      playerId: player.id,
      playerUid: player.uid,
      playerName: player.name,
      playerEmail: player.email,
      amount,
      method,
      destination,
      status: 'pending',
      requestedAt: new Date().toISOString(),
    };

    db.withdrawals.unshift(newWd);
    saveDb(db);

    res.status(201).json({
      withdrawal: newWd,
      player: sanitizePlayer(player),
    });
  });

  app.post('/api/player/deposits', requirePlayer, (req: Request, res: Response) => {
    const db = loadDb();
    if (db.appSettings?.maintenanceMode) {
      res.status(503).json({ error: 'App is currently under maintenance. Deposits are paused.' });
      return;
    }
    if (db.paymentSettings && db.paymentSettings.upiEnabled === false) {
      res.status(503).json({ error: 'UPI coin deposits are temporarily disabled by Admin.' });
      return;
    }
    const session = (req as Request & { playerSession: ActiveSession }).playerSession;
    const player = db.players.find((p) => p.id === session.userId);
    if (!player) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    const coinAmount = req.body?.coinAmount !== undefined ? Math.floor(Number(req.body.coinAmount) || 0) : undefined;
    const minCoins = db.paymentSettings?.minAddCoins ?? 1;
    const maxCoins = db.paymentSettings?.maxAddCoins ?? 50000;
    if (coinAmount !== undefined && (coinAmount < minCoins || coinAmount > maxCoins)) {
      res.status(400).json({ error: `Coins amount must be between ${minCoins} and ${maxCoins}.` });
      return;
    }

    const amount = Math.max(1, Number(req.body?.amount) || 0);
    const method = String(req.body?.method || 'UPI QR').trim() || 'UPI QR';
    const utrRef = String(req.body?.utrRef || '').replace(/\s+/g, '');
    const screenshotDataUrl = req.body?.screenshotDataUrl;

    if (amount < 1 || amount > 50000) {
      res.status(400).json({ error: 'Deposit amount must be between ₹1 and ₹50,000.' });
      return;
    }
    if (!utrRef || utrRef.length < 6) {
      res.status(400).json({ error: 'Valid UTR / Transaction ID is required.' });
      return;
    }
    if (screenshotDataUrl && !isSafeImageSource(screenshotDataUrl)) {
      res.status(400).json({ error: 'Screenshot must be a valid JPG, PNG, or WEBP image.' });
      return;
    }

    const deposits = db.deposits || [];
    const duplicateUtr = deposits.some(
      (d) =>
        (d.status === 'PENDING' || d.status === 'SUCCESS') &&
        String(d.utrRef || '').replace(/\s+/g, '') === utrRef
    );
    if (duplicateUtr) {
      res.status(409).json({ error: 'Duplicate transaction blocked: this UTR has already been submitted or credited.' });
      return;
    }

    const newDeposit: StoredDeposit = {
      id: `dep-${Date.now()}`,
      code: `DEP-${5500 + deposits.length + 1}`,
      playerId: player.id,
      playerUid: player.uid,
      playerName: player.name,
      amount,
      coinAmount,
      method,
      utrRef,
      screenshotDataUrl: screenshotDataUrl ? String(screenshotDataUrl).trim() : undefined,
      status: 'PENDING',
      requestedAt: new Date().toISOString(),
    };

    db.deposits = [newDeposit, ...deposits];

    if (db.appSettings?.autoVerifyDeposits === true) {
      verifyDepositAutomatically(db, newDeposit);
    }

    saveDb(db);
    res.status(201).json({
      deposit: newDeposit,
      player: sanitizePlayer(player),
    });
  });

  // Vite middleware for development / static serving for production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillBattle server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
