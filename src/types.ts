export type UserRole = 'admin' | 'player';

export type PlayerStatus = 'active' | 'blocked';

export interface Player {
  id: string;
  uid: string;
  name: string;
  email: string;
  gameId: string;
  gameName?: string;
  gameUid?: string;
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

export interface PlayerDetails extends Player {
  joinedMatches: {
    matchId: string;
    matchCode: string;
    title: string;
    game: string;
    scheduledAt: string;
    status: MatchStatus;
    entryFee: number;
    kills: number;
    rank: number | null;
    prizeWon: number;
  }[];
  withdrawals: WithdrawalRequest[];
}

export type MatchStatus = 'upcoming' | 'active' | 'completed' | 'cancelled';
export type MatchFormat = 'Solo' | 'Duo' | 'Squad';

export interface MatchParticipant {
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

export interface Match {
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
  publishedToUserPanel?: boolean;
  publishedAt?: string;
  categoryId?: string;
  rank1Prize?: number;
  rank2Prize?: number;
  rank3Prize?: number;
  bannerUrl?: string;
  participants: MatchParticipant[];
}

export type WithdrawalStatus = 'pending' | 'approved' | 'rejected';

export interface WithdrawalRequest {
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

export interface DepositRequest {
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

export interface PaymentSettings {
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

export interface AppControlSettings {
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

export type CategoryArtVariant = 'battle' | 'headshot' | 'yellow' | 'promo';

export interface TournamentCategory {
  id: string;
  slug: string;
  title: string;
  shortTag: string;
  accentGradient: string;
  artVariant: CategoryArtVariant;
  badgeLabel: string;
  isPrivateContest?: boolean;
  bannerUrl?: string;
}

export interface BannerItem {
  id: string;
  imageUrl: string;
  badgeText?: string;
  title?: string;
  subtitle?: string;
  targetMatchId?: string;
  active: boolean;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  category?: string;
  date: string;
  pinned?: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  targetUserId?: string;
  createdAt: string;
}

export interface PromoSubmission {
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

export interface SupportTicket {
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

export interface FeedbackEntry {
  id: string;
  username: string;
  rating: number;
  comment: string;
  createdAt: string;
  avatarUrl?: string;
}

export interface AdminDashboardStats {
  totalPlayers: number;
  activePlayers: number;
  blockedPlayers: number;
  totalMatches: number;
  activeMatches: number;
  upcomingMatches: number;
  completedMatches: number;
  totalWalletBalance: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsAmount: number;
  pendingDepositsCount?: number;
  pendingPromosCount?: number;
  openTicketsCount?: number;
  maintenanceMode?: boolean;
}

export interface AuthSession {
  token: string;
  user: {
    id: string;
    uid?: string;
    name: string;
    email: string;
    role: UserRole;
  };
}
