import React, { useState, useEffect, useCallback } from 'react';
import {
  Sliders,
  Image as ImageIcon,
  Megaphone,
  Save,
  Plus,
  Trash2,
  Pin,
  PinOff,
  Bell,
  Send,
  Layers,
  Eye,
  EyeOff,
  Edit3,
  X,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  AppControlSettings,
  BannerItem,
  TournamentCategory,
  AnnouncementItem,
  AppNotification,
  Match,
} from '../types';

interface UserAppControlsViewProps {
  token: string;
  onDataChanged: () => void;
  onSessionExpired?: () => void;
}

type ControlSubTab = 'settings' | 'banners' | 'notices';

export const UserAppControlsView: React.FC<UserAppControlsViewProps> = ({
  token,
  onDataChanged,
  onSessionExpired,
}) => {
  const [subTab, setSubTab] = useState<ControlSubTab>('settings');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Settings
  const [settings, setSettings] = useState<AppControlSettings>({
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
  });
  const [numericSettings, setNumericSettings] = useState({
    minWithdrawal: '',
    maxWithdrawal: '',
    referralFriendBonus: '',
    referralOwnerBonus: '',
    promoChallengeReward: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [upiControlsExpanded, setUpiControlsExpanded] = useState(false);

  // Banners & Categories
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [bannersExpanded, setBannersExpanded] = useState(false);
  const [showBannerForm, setShowBannerForm] = useState(false);
  const [categories, setCategories] = useState<TournamentCategory[]>([]);
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);
  const [newBanner, setNewBanner] = useState({
    imageUrl: '',
    badgeText: '',
    title: '',
    subtitle: '',
    targetMatchId: '',
  });
  const [editingCategory, setEditingCategory] = useState<TournamentCategory | null>(null);
  const [catForm, setCatForm] = useState<{
    title: string;
    shortTag: string;
    badgeLabel: string;
    isPrivateContest: boolean;
    bannerUrl: string;
  }>({
    title: '',
    shortTag: '',
    badgeLabel: 'FREE FIRE INDIA',
    isPrivateContest: false,
    bannerUrl: '',
  });
  const [showCatForm, setShowCatForm] = useState(false);
  const [categoryBannerInputs, setCategoryBannerInputs] = useState<Record<string, string>>({});
  const [savingCategoryBannerId, setSavingCategoryBannerId] = useState<string | null>(null);

  // Announcements & Notifications
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsExpanded, setNotificationsExpanded] = useState(false);
  const [showNotifForm, setShowNotifForm] = useState(false);
  const [newAnn, setNewAnn] = useState({
    title: '',
    body: '',
    category: 'FairPlay',
    pinned: true,
  });
  const [newNotif, setNewNotif] = useState({
    title: '',
    body: '',
    targetUserId: '',
  });

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ type, text });
  };

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 2500);
    return () => clearTimeout(t);
  }, [feedback]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [sRes, bRes, cRes, mRes, aRes, nRes] = await Promise.all([
        fetch('/api/admin/settings', { headers }),
        fetch('/api/admin/banners', { headers }),
        fetch('/api/admin/categories', { headers }),
        fetch('/api/admin/matches', { headers }),
        fetch('/api/admin/announcements', { headers }),
        fetch('/api/admin/notifications', { headers }),
      ]);

      if ([sRes, bRes, cRes, mRes, aRes, nRes].some((r) => r.status === 401 || r.status === 403)) {
        onSessionExpired?.();
        return;
      }

      if (!sRes.ok || !bRes.ok || !cRes.ok || !mRes.ok || !aRes.ok || !nRes.ok) {
        showToast('Some user app control sections failed to load. Please refresh.', 'error');
      }

      if (sRes.ok) {
        const d = await sRes.json();
        if (d.settings) {
          setSettings(d.settings);
          setNumericSettings({
            minWithdrawal: d.settings.minWithdrawal > 0 ? String(d.settings.minWithdrawal) : '',
            maxWithdrawal:
              (d.settings.maxWithdrawal ?? 10000) > 0 ? String(d.settings.maxWithdrawal ?? 10000) : '',
            referralFriendBonus: d.settings.referralFriendBonus > 0 ? String(d.settings.referralFriendBonus) : '',
            referralOwnerBonus: d.settings.referralOwnerBonus > 0 ? String(d.settings.referralOwnerBonus) : '',
            promoChallengeReward: d.settings.promoChallengeReward > 0 ? String(d.settings.promoChallengeReward) : '',
          });
        }
      }
      if (bRes.ok) setBanners((await bRes.json()).banners || []);
      if (cRes.ok) {
        const cats: TournamentCategory[] = (await cRes.json()).categories || [];
        setCategories(cats);
        const bannerMap: Record<string, string> = {};
        cats.forEach((c) => {
          bannerMap[c.id] = c.bannerUrl || '';
        });
        setCategoryBannerInputs(bannerMap);
      }
      if (mRes.ok) setMatches((await mRes.json()).matches || []);
      if (aRes.ok) setAnnouncements((await aRes.json()).announcements || []);
      if (nRes.ok) setNotifications((await nRes.json()).notifications || []);
    } catch {
      showToast('Network error while loading user panel controls.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, onSessionExpired]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Handlers
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const minWd = Math.max(1, Number(numericSettings.minWithdrawal) || 1);
      const maxWd = Math.max(minWd, Number(numericSettings.maxWithdrawal) || minWd);
      const payload: AppControlSettings = {
        ...settings,
        minWithdrawal: minWd,
        maxWithdrawal: maxWd,
        referralFriendBonus: Math.max(0, Number(numericSettings.referralFriendBonus) || 0),
        referralOwnerBonus: Math.max(0, Number(numericSettings.referralOwnerBonus) || 0),
        promoChallengeReward: Math.max(0, Number(numericSettings.promoChallengeReward) || 0),
      };
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSettings(data.settings);
        setNumericSettings({
          minWithdrawal: data.settings.minWithdrawal > 0 ? String(data.settings.minWithdrawal) : '',
          maxWithdrawal:
            (data.settings.maxWithdrawal ?? 10000) > 0
              ? String(data.settings.maxWithdrawal ?? 10000)
              : '',
          referralFriendBonus: data.settings.referralFriendBonus > 0 ? String(data.settings.referralFriendBonus) : '',
          referralOwnerBonus: data.settings.referralOwnerBonus > 0 ? String(data.settings.referralOwnerBonus) : '',
          promoChallengeReward: data.settings.promoChallengeReward > 0 ? String(data.settings.promoChallengeReward) : '',
        });
        showToast('User Panel settings & UPI config saved.');
        onDataChanged();
      } else {
        showToast(data?.error || 'Failed to save settings.', 'error');
      }
    } catch {
      showToast('Network error while saving settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleQuickToggle = async (field: 'maintenanceMode' | 'registrationsEnabled') => {
    const prevSettings = settings;
    const nextValue = !prevSettings[field];
    const optimistic: AppControlSettings = {
      ...prevSettings,
      [field]: nextValue,
    };
    setSettings(optimistic);
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ [field]: nextValue }),
      });
      if (res.status === 401 || res.status === 403) {
        setSettings(prevSettings);
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.settings) {
        setSettings(data.settings);
        if (field === 'maintenanceMode') {
          showToast(
            data.settings.maintenanceMode
              ? 'Maintenance Mode ON — User App paused.'
              : 'Maintenance Mode OFF — User App is Live & Open.'
          );
        } else {
          showToast(
            data.settings.registrationsEnabled
              ? 'Player Registrations enabled.'
              : 'Player Registrations paused.'
          );
        }
        onDataChanged();
      } else {
        setSettings(prevSettings);
        showToast(data?.error || 'Failed to update status.', 'error');
      }
    } catch {
      setSettings(prevSettings);
      showToast('Network error while updating status.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/banners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...newBanner, active: true }),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBanners((prev) => [data.banner, ...prev]);
        setNewBanner({ imageUrl: '', badgeText: '', title: '', subtitle: '', targetMatchId: '' });
        setShowBannerForm(false);
        showToast('Banner added to User Panel carousel.');
      } else {
        showToast(data?.error || 'Could not add banner.', 'error');
      }
    } catch {
      showToast('Network error while adding banner.', 'error');
    }
  };

  const handleToggleBanner = async (banner: BannerItem) => {
    try {
      const res = await fetch(`/api/admin/banners/${banner.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ active: !banner.active }),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBanners((prev) => prev.map((b) => (b.id === banner.id ? data.banner : b)));
        showToast(data.banner.active ? 'Banner activated.' : 'Banner hidden.');
      } else {
        showToast(data?.error || 'Could not update banner.', 'error');
      }
    } catch {
      showToast('Network error while updating banner.', 'error');
    }
  };

  const handleDeleteBanner = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/banners/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      if (res.ok) {
        setBanners((prev) => prev.filter((b) => b.id !== id));
        showToast('Banner deleted.');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data?.error || 'Could not delete banner.', 'error');
      }
    } catch {
      showToast('Network error while deleting banner.', 'error');
    }
  };

  const openCreateCategory = () => {
    setEditingCategory(null);
    setCatForm({
      title: '',
      shortTag: '',
      badgeLabel: 'FREE FIRE INDIA',
      isPrivateContest: false,
      bannerUrl: '',
    });
    setCategoriesExpanded(true);
    setShowCatForm(true);
  };

  const openEditCategory = (cat: TournamentCategory) => {
    setEditingCategory(cat);
    setCatForm({
      title: cat.title,
      shortTag: cat.shortTag,
      badgeLabel: cat.badgeLabel,
      isPrivateContest: Boolean(cat.isPrivateContest),
      bannerUrl: cat.bannerUrl || '',
    });
    setCategoriesExpanded(true);
    setShowCatForm(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingCategory ? `/api/admin/categories/${editingCategory.id}` : '/api/admin/categories';
      const method = editingCategory ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          ...catForm,
          bannerUrl: catForm.bannerUrl.trim(),
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (editingCategory) {
          setCategories((prev) => prev.map((c) => (c.id === editingCategory.id ? data.category : c)));
          showToast(`Category "${data.category.title}" updated.`);
        } else {
          setCategories((prev) => [...prev, data.category]);
          showToast(`Category "${data.category.title}" created.`);
        }
        setCategoryBannerInputs((prev) => ({
          ...prev,
          [data.category.id]: data.category.bannerUrl || '',
        }));
        setShowCatForm(false);
      } else {
        showToast(data?.error || 'Could not save category.', 'error');
      }
    } catch {
      showToast('Network error while saving category.', 'error');
    }
  };

  const handleSaveCategoryBanner = async (cat: TournamentCategory) => {
    setSavingCategoryBannerId(cat.id);
    try {
      const bannerUrl = (categoryBannerInputs[cat.id] ?? '').trim();
      const res = await fetch(`/api/admin/categories/${cat.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ bannerUrl }),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCategories((prev) => prev.map((c) => (c.id === cat.id ? data.category : c)));
        setCategoryBannerInputs((prev) => ({
          ...prev,
          [cat.id]: data.category.bannerUrl || '',
        }));
        showToast(
          data.category.bannerUrl
            ? `Banner URL saved for "${cat.title}".`
            : `Banner URL cleared for "${cat.title}".`
        );
      } else {
        showToast(data?.error || 'Could not update category banner URL.', 'error');
      }
    } catch {
      showToast('Network error while updating category banner.', 'error');
    } finally {
      setSavingCategoryBannerId(null);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/categories/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      if (res.ok) {
        setCategories((prev) => prev.filter((c) => c.id !== id));
        showToast('Category deleted.');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data?.error || 'Could not delete category.', 'error');
      }
    } catch {
      showToast('Network error while deleting category.', 'error');
    }
  };

  const handleAddAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(newAnn),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setAnnouncements((prev) => [data.announcement, ...prev]);
        setNewAnn({ title: '', body: '', category: 'FairPlay', pinned: false });
        showToast('Announcement published.');
      } else {
        showToast(data?.error || 'Could not publish announcement.', 'error');
      }
    } catch {
      showToast('Network error while publishing announcement.', 'error');
    }
  };

  const handleTogglePin = async (ann: AnnouncementItem) => {
    try {
      const res = await fetch(`/api/admin/announcements/${ann.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ pinned: !ann.pinned }),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setAnnouncements((prev) => prev.map((a) => (a.id === ann.id ? data.announcement : a)));
        showToast(data.announcement.pinned ? 'Pinned to top Notice Marquee.' : 'Unpinned from marquee.');
      } else {
        showToast(data?.error || 'Could not update announcement.', 'error');
      }
    } catch {
      showToast('Network error while updating announcement.', 'error');
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/announcements/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      if (res.ok) {
        setAnnouncements((prev) => prev.filter((a) => a.id !== id));
        showToast('Announcement removed.');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data?.error || 'Could not remove announcement.', 'error');
      }
    } catch {
      showToast('Network error while removing announcement.', 'error');
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(newNotif),
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setNotifications((prev) => [data.notification, ...prev]);
        setNewNotif({ title: '', body: '', targetUserId: '' });
        setShowNotifForm(false);
        showToast('Push notification dispatched.');
      } else {
        showToast(data?.error || 'Could not send notification.', 'error');
      }
    } catch {
      showToast('Network error while sending notification.', 'error');
    }
  };

  const handleDeleteNotification = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/notifications/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        onSessionExpired?.();
        return;
      }
      if (res.ok) {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        showToast('Notification deleted.');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data?.error || 'Could not delete notification.', 'error');
      }
    } catch {
      showToast('Network error while deleting notification.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="bg-[#0f1624] border border-slate-800 rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto">
        {(
          [
            { id: 'settings', label: 'App & UPI Settings', icon: Sliders, badge: settings.maintenanceMode ? 'MAINT' : undefined },
            { id: 'banners', label: 'Banners & Categories', icon: ImageIcon },
            { id: 'notices', label: 'Notices & Alerts', icon: Megaphone },
          ] as {
            id: ControlSubTab;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
            badge?: string;
          }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[42px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/40'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px]">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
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
          <button type="button" onClick={() => setFeedback(null)} className="p-1 hover:text-white shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-[#0f1624] border border-slate-800 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* TAB 1: APP SETTINGS & UPI */}
          {subTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="space-y-5">
              {/* System Toggles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#0f1624] border border-slate-800 rounded-xl p-4 sm:p-5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      {settings.maintenanceMode && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
                      <span>Maintenance Mode</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Pauses new signups, match joins, and withdrawals in User Panel.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => handleQuickToggle('maintenanceMode')}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                      settings.maintenanceMode
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {settings.maintenanceMode ? 'ON (Active)' : 'OFF'}
                  </button>
                </div>

                <div className="bg-[#0f1624] border border-slate-800 rounded-xl p-4 sm:p-5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white">Player Registrations</div>
                    <p className="text-xs text-slate-400 mt-1">
                      Allow new users to create accounts from the User Panel.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => handleQuickToggle('registrationsEnabled')}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                      settings.registrationsEnabled
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                        : 'bg-red-500/20 text-red-300 border-red-500/50'
                    }`}
                  >
                    {settings.registrationsEnabled ? 'Enabled' : 'Paused'}
                  </button>
                </div>
              </div>

              {/* Payment & Support Configuration */}
              <div className="bg-[#0f1624] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setUpiControlsExpanded((prev) => !prev)}
                    className="flex items-center gap-2.5 text-left cursor-pointer group"
                  >
                    <Sliders className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors">
                        UPI Deposit, Withdrawal &amp; Support Controls
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Merchant UPI ID, withdrawal limits, support links &amp; referral bonuses
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpiControlsExpanded((prev) => !prev)}
                    className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-xl cursor-pointer shrink-0"
                    aria-expanded={upiControlsExpanded}
                  >
                    {upiControlsExpanded ? (
                      <>
                        <ChevronUp className="w-4 h-4" />
                        <span>Collapse</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-4 h-4" />
                        <span>Expand</span>
                      </>
                    )}
                  </button>
                </div>

                {upiControlsExpanded && (
                  <div className="space-y-4 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">Merchant UPI ID (Add Coins)</label>
                        <input
                          type="text"
                          required
                          value={settings.merchantUpiId}
                          onChange={(e) => setSettings({ ...settings, merchantUpiId: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-[#090d16] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">Merchant UPI Label</label>
                        <input
                          type="text"
                          required
                          value={settings.upiLabel}
                          onChange={(e) => setSettings({ ...settings, upiLabel: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#090d16] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">Min Winning Withdrawal (₹)</label>
                        <input
                          type="number"
                          min={1}
                          required
                          placeholder="20"
                          value={numericSettings.minWithdrawal}
                          onChange={(e) => setNumericSettings({ ...numericSettings, minWithdrawal: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-[#090d16] border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">Max Winning Withdrawal (₹)</label>
                        <input
                          type="number"
                          min={1}
                          required
                          placeholder="10000"
                          value={numericSettings.maxWithdrawal}
                          onChange={(e) => setNumericSettings({ ...numericSettings, maxWithdrawal: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-[#090d16] border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">Support Email</label>
                        <input
                          type="email"
                          required
                          value={settings.supportEmail}
                          onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#090d16] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">Support Telegram Link</label>
                        <input
                          type="url"
                          required
                          value={settings.supportTelegram}
                          onChange={(e) => setSettings({ ...settings, supportTelegram: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#090d16] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">Referral Friend Bonus (₹)</label>
                        <input
                          type="number"
                          min={0}
                          placeholder="-"
                          value={numericSettings.referralFriendBonus}
                          onChange={(e) => setNumericSettings({ ...numericSettings, referralFriendBonus: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-[#090d16] border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">Referral Owner Bonus (₹)</label>
                        <input
                          type="number"
                          min={0}
                          placeholder="-"
                          value={numericSettings.referralOwnerBonus}
                          onChange={(e) => setNumericSettings({ ...numericSettings, referralOwnerBonus: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-[#090d16] border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">YT Shorts Promo Reward (₹)</label>
                        <input
                          type="number"
                          min={0}
                          placeholder="-"
                          value={numericSettings.promoChallengeReward}
                          onChange={(e) => setNumericSettings({ ...numericSettings, promoChallengeReward: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-[#090d16] border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingSettings ? 'Saving...' : 'Save App Controls'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: BANNERS & CATEGORIES */}
          {subTab === 'banners' && (
            <div className="space-y-6">
              {/* Hero Banners */}
              <section className="bg-[#0f1624] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setBannersExpanded((prev) => !prev)}
                    className="flex items-center gap-2.5 text-left cursor-pointer group"
                  >
                    <ImageIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors">
                        Home Carousel Banners ({banners.length})
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Shown in User Panel Home slider · {banners.filter((b) => b.active).length} active
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBannersExpanded(true);
                        setShowBannerForm((prev) => !prev);
                      }}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Banner</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBannersExpanded((prev) => !prev)}
                      className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-xl cursor-pointer shrink-0"
                      aria-expanded={bannersExpanded}
                    >
                      {bannersExpanded ? (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          <span>Collapse</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          <span>Expand</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {bannersExpanded && (
                  <div className="space-y-4">
                    {showBannerForm && (
                      <form onSubmit={handleAddBanner} className="bg-[#090d16] p-3.5 rounded-xl border border-slate-700 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-white">New Carousel Banner</span>
                          <button
                            type="button"
                            onClick={() => setShowBannerForm(false)}
                            className="text-slate-400 hover:text-white cursor-pointer"
                            aria-label="Close banner form"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                          <input
                            type="url"
                            required
                            value={newBanner.imageUrl}
                            onChange={(e) => setNewBanner({ ...newBanner, imageUrl: e.target.value })}
                            placeholder="Banner Image https:// URL"
                            className="lg:col-span-2 min-h-[42px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-emerald-500"
                          />
                          <input
                            type="text"
                            value={newBanner.badgeText}
                            onChange={(e) => setNewBanner({ ...newBanner, badgeText: e.target.value })}
                            placeholder="Badge (e.g. MEGA CUP)"
                            className="min-h-[42px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-emerald-500"
                          />
                          <input
                            type="text"
                            value={newBanner.title}
                            onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })}
                            placeholder="Banner Title"
                            className="min-h-[42px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-emerald-500"
                          />
                          <button
                            type="submit"
                            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Save Banner</span>
                          </button>
                          <input
                            type="text"
                            value={newBanner.subtitle}
                            onChange={(e) => setNewBanner({ ...newBanner, subtitle: e.target.value })}
                            placeholder="Subtitle (optional)"
                            className="sm:col-span-2 lg:col-span-3 min-h-[40px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-emerald-500"
                          />
                          <select
                            value={newBanner.targetMatchId}
                            onChange={(e) => setNewBanner({ ...newBanner, targetMatchId: e.target.value })}
                            className="lg:col-span-2 min-h-[40px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-emerald-500"
                          >
                            <option value="">Link to Match (Optional)</option>
                            {matches.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.code} — {m.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      </form>
                    )}

                    {banners.length === 0 ? (
                      <div className="bg-[#090d16] border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
                        No carousel banners added yet. Click &ldquo;Add Banner&rdquo; to create one.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {banners.map((b) => (
                          <div key={b.id} className="bg-[#090d16] border border-slate-800 rounded-xl overflow-hidden flex flex-col">
                            <div className="relative h-32 bg-slate-900">
                              <img
                                src={b.imageUrl}
                                alt={b.title || 'Banner'}
                                referrerPolicy="no-referrer"
                                className={`w-full h-full object-cover ${b.active ? 'opacity-85' : 'opacity-35 grayscale'}`}
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent p-3 flex flex-col justify-end">
                                {b.badgeText && (
                                  <span className="text-[10px] font-bold text-emerald-400 uppercase">{b.badgeText}</span>
                                )}
                                <div className="text-sm font-bold text-white truncate">{b.title || 'Untitled Banner'}</div>
                                {b.subtitle && <div className="text-xs text-slate-300 truncate">{b.subtitle}</div>}
                              </div>
                            </div>
                            <div className="p-2.5 flex items-center justify-between gap-2">
                              <span className={`text-xs font-medium ${b.active ? 'text-emerald-400' : 'text-slate-500'}`}>
                                {b.active ? 'Active on User Home' : 'Hidden'}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleBanner(b)}
                                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
                                >
                                  {b.active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                  <span>{b.active ? 'Hide' : 'Show'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBanner(b.id)}
                                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-red-400 bg-red-950/40 hover:bg-red-900/50 border border-red-800/50 rounded-lg cursor-pointer"
                                  aria-label="Delete banner"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Tournament Categories */}
              <section className="bg-[#0f1624] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setCategoriesExpanded((prev) => !prev)}
                    className="flex items-center gap-2.5 text-left cursor-pointer group"
                  >
                    <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors">
                        Tournament Game Categories ({categories.length})
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Home Play cards (Battle Royale, FF Survival, 1v1, 2v2, Free Match, Private Contest)
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={openCreateCategory}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Category</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategoriesExpanded((prev) => !prev)}
                      className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-xl cursor-pointer shrink-0"
                      aria-expanded={categoriesExpanded}
                    >
                      {categoriesExpanded ? (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          <span>Collapse</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          <span>Expand</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {categoriesExpanded && (
                  <div className="space-y-4">
                    {showCatForm && (
                      <form onSubmit={handleSaveCategory} className="bg-[#090d16] border border-slate-700 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-white">
                            {editingCategory ? `Edit Category: ${editingCategory.title}` : 'New Tournament Category'}
                          </span>
                          <button type="button" onClick={() => setShowCatForm(false)} className="text-slate-400 hover:text-white cursor-pointer">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            required
                            value={catForm.title}
                            onChange={(e) => setCatForm({ ...catForm, title: e.target.value })}
                            placeholder="Category Title (e.g. CLASH 1V1)"
                            className="min-h-[42px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white"
                          />
                          <input
                            type="text"
                            required
                            value={catForm.shortTag}
                            onChange={(e) => setCatForm({ ...catForm, shortTag: e.target.value })}
                            placeholder="Short Tag (e.g. Custom Room)"
                            className="min-h-[42px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white"
                          />
                          <input
                            type="text"
                            value={catForm.badgeLabel}
                            onChange={(e) => setCatForm({ ...catForm, badgeLabel: e.target.value })}
                            placeholder="Badge (e.g. FREE FIRE INDIA)"
                            className="min-h-[42px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                          <div className="sm:col-span-2">
                            <input
                              type="url"
                              value={catForm.bannerUrl}
                              onChange={(e) => setCatForm({ ...catForm, bannerUrl: e.target.value })}
                              placeholder="Category Banner Image https:// URL (optional)"
                              className="w-full min-h-[42px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white placeholder-slate-500"
                            />
                          </div>
                          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={catForm.isPrivateContest}
                              onChange={(e) => setCatForm({ ...catForm, isPrivateContest: e.target.checked })}
                              className="w-4 h-4 accent-emerald-500"
                            />
                            <span>Private Contest Category</span>
                          </label>
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
                          >
                            Save Category
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {categories.map((cat) => (
                        <div
                          key={cat.id}
                          className="p-3.5 bg-[#090d16] border border-slate-800 rounded-xl flex flex-col justify-between gap-3"
                        >
                          {cat.bannerUrl && (
                            <div className="relative h-20 rounded-lg overflow-hidden bg-slate-900 border border-slate-800/80">
                              <img
                                src={cat.bannerUrl}
                                alt={cat.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[10px] font-bold text-emerald-400 uppercase">{cat.badgeLabel}</div>
                              <div className="text-sm font-bold text-white truncate">{cat.title}</div>
                              <div className="text-xs text-slate-400 truncate">{cat.shortTag}</div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditCategory(cat)}
                                className="p-2 text-slate-300 hover:text-white bg-slate-800 rounded-lg cursor-pointer"
                                aria-label="Edit category"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat.id)}
                                className="p-2 text-slate-400 hover:text-red-400 bg-slate-800/60 rounded-lg cursor-pointer"
                                aria-label="Delete category"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 pt-2 border-t border-slate-800/70">
                            <input
                              type="url"
                              value={categoryBannerInputs[cat.id] ?? ''}
                              onChange={(e) =>
                                setCategoryBannerInputs((prev) => ({
                                  ...prev,
                                  [cat.id]: e.target.value,
                                }))
                              }
                              placeholder="Add Banner https:// URL"
                              className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                            />
                            <button
                              type="button"
                              disabled={savingCategoryBannerId === cat.id}
                              onClick={() => handleSaveCategoryBanner(cat)}
                              className="min-h-[34px] px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shrink-0"
                            >
                              {savingCategoryBannerId === cat.id ? '...' : 'Save'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 3: NOTICES & PUSH NOTIFICATIONS */}
          {subTab === 'notices' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Announcements / Marquee Notice */}
              <section className="bg-[#0f1624] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-rose-400" />
                    <span>Notice Marquee &amp; Announcements</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Pinned announcements scroll in the top NOTICE bar on User Home.
                  </p>
                </div>

                <form onSubmit={handleAddAnnouncement} className="space-y-3 bg-[#090d16] p-3.5 rounded-xl border border-slate-800">
                  <input
                    type="text"
                    required
                    value={newAnn.title}
                    onChange={(e) => setNewAnn({ ...newAnn, title: e.target.value })}
                    placeholder="Notice Headline (appears in marquee if pinned)"
                    className="w-full min-h-[42px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white"
                  />
                  <textarea
                    required
                    rows={2}
                    value={newAnn.body}
                    onChange={(e) => setNewAnn({ ...newAnn, body: e.target.value })}
                    placeholder="Full announcement details..."
                    className="w-full px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newAnn.pinned}
                        onChange={(e) => setNewAnn({ ...newAnn, pinned: e.target.checked })}
                        className="w-4 h-4 accent-emerald-500"
                      />
                      <span>Pin to Top Notice Bar</span>
                    </label>
                    <button
                      type="submit"
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Publish Notice</span>
                    </button>
                  </div>
                </form>

                <div className="space-y-2.5">
                  {announcements.map((a) => (
                    <div key={a.id} className="p-3.5 bg-[#090d16] border border-slate-800 rounded-xl space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            {a.pinned && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold uppercase">
                                PINNED
                              </span>
                            )}
                            <span className="text-[11px] font-mono text-slate-500">{a.date}</span>
                          </div>
                          <div className="text-xs font-semibold text-white mt-1">{a.title}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleTogglePin(a)}
                            className="p-2 text-slate-300 hover:text-amber-300 bg-slate-800 rounded-lg cursor-pointer"
                            title={a.pinned ? 'Unpin' : 'Pin to marquee'}
                          >
                            {a.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAnnouncement(a.id)}
                            className="p-2 text-slate-400 hover:text-red-400 bg-slate-800/60 rounded-lg cursor-pointer"
                            title="Delete announcement"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-400">{a.body}</p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Push Notifications */}
              <section className="bg-[#0f1624] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setNotificationsExpanded((prev) => !prev)}
                    className="flex items-center gap-2.5 text-left cursor-pointer group"
                  >
                    <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors">
                        Push Notifications ({notifications.length})
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Send alerts to all players or a specific Player UID (e.g. SB-104821).
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsExpanded(true);
                        setShowNotifForm((prev) => !prev);
                      }}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Send Alert</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotificationsExpanded((prev) => !prev)}
                      className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-xl cursor-pointer shrink-0"
                      aria-expanded={notificationsExpanded}
                    >
                      {notificationsExpanded ? (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          <span>Collapse</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          <span>Expand</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {notificationsExpanded && (
                  <div className="space-y-4">
                    {showNotifForm && (
                      <form onSubmit={handleSendNotification} className="space-y-3 bg-[#090d16] p-3.5 rounded-xl border border-slate-700">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-white">New Push Notification</span>
                          <button
                            type="button"
                            onClick={() => setShowNotifForm(false)}
                            className="text-slate-400 hover:text-white cursor-pointer"
                            aria-label="Close notification form"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <input
                          type="text"
                          required
                          value={newNotif.title}
                          onChange={(e) => setNewNotif({ ...newNotif, title: e.target.value })}
                          placeholder="Notification Title"
                          className="w-full min-h-[42px] px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white"
                        />
                        <textarea
                          required
                          rows={2}
                          value={newNotif.body}
                          onChange={(e) => setNewNotif({ ...newNotif, body: e.target.value })}
                          placeholder="Notification body message..."
                          className="w-full px-3 py-2 text-xs bg-[#0f1624] border border-slate-800 rounded-lg text-white"
                        />
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            value={newNotif.targetUserId}
                            onChange={(e) => setNewNotif({ ...newNotif, targetUserId: e.target.value })}
                            placeholder="Target Player UID (blank = All Users)"
                            className="flex-1 min-h-[40px] px-3 py-2 text-xs font-mono bg-[#0f1624] border border-slate-800 rounded-lg text-white"
                          />
                          <button
                            type="submit"
                            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send Alert</span>
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="space-y-2.5">
                      {notifications.length === 0 ? (
                        <div className="text-xs text-slate-500 py-4 text-center">No notifications sent yet.</div>
                      ) : (
                        notifications.map((n) => (
                          <div key={n.id} className="p-3.5 bg-[#090d16] border border-slate-800 rounded-xl flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                                <span className="text-emerald-400">
                                  {n.targetUserId ? `Target: ${n.targetUserId}` : 'All Players'}
                                </span>
                                <span>·</span>
                                <span>{new Date(n.createdAt).toLocaleDateString('en-IN')}</span>
                              </div>
                              <div className="text-xs font-semibold text-white mt-1">{n.title}</div>
                              <p className="text-xs text-slate-400 mt-0.5">{n.body}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteNotification(n.id)}
                              className="p-2 text-slate-400 hover:text-red-400 bg-slate-800/60 rounded-lg cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
};
