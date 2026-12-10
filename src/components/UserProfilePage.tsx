import { AlertCircle, Bell, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, Save, Shield, Trash2, User, X, Settings, AlertTriangle, KeyRound, Package, Tv, LogOut } from 'lucide-react';
import { useState, useRef, useEffect, FormEvent, ChangeEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { updatePassword, updateEmail, updateProfile, sendEmailVerification, reauthenticateWithCredential, EmailAuthProvider, deleteUser } from 'firebase/auth';
import { doc, setDoc, getDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { OperationType, handleFirestoreError } from '../lib/firebase';
import '../styles/auth-pages.css';

interface UserProfilePageProps {
  onShowToast: (msg: string) => void;
  onClose: () => void;
}

type TabId = 'profile' | 'security' | 'notifications' | 'danger';

export function UserProfilePage({ onShowToast, onClose }: UserProfilePageProps) {
  const { user, profile, signOutUser } = useAuth();
  const [activeTab, setActiveTab] = useState<TabId>('profile');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Profile tab
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [email, setEmail] = useState(profile?.email || user?.email || '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || user?.photoURL || '');

  // Security tab
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState(0);

  // Notifications tab
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyPush, setNotifyPush] = useState(true);
  const [notifySMS, setNotifySMS] = useState(false);
  const [notifyMarketing, setNotifyMarketing] = useState(false);

  // Danger zone
  const [deleteConfirm, setDeleteConfirm] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem(`pb_notify_${user?.uid}`);
    if (saved) {
      try {
        const prefs = JSON.parse(saved);
        setNotifyEmail(prefs.email ?? true);
        setNotifyPush(prefs.push ?? true);
        setNotifySMS(prefs.sms ?? false);
        setNotifyMarketing(prefs.marketing ?? false);
      } catch {}
    }
  }, [user?.uid]);

  const saveNotificationPrefs = () => {
    if (!user) return;
    const prefs = { email: notifyEmail, push: notifyPush, sms: notifySMS, marketing: notifyMarketing };
    localStorage.setItem(`pb_notify_${user.uid}`, JSON.stringify(prefs));
    setSuccess('Notification preferences saved.');
    setTimeout(() => setSuccess(null), 2000);
  };

  useEffect(() => {
    if (newPassword.length > 0) {
      let score = 0;
      if (newPassword.length >= 8) score++;
      if (/[A-Z]/.test(newPassword)) score++;
      if (/[a-z]/.test(newPassword)) score++;
      if (/[0-9]/.test(newPassword)) score++;
      if (/[^A-Za-z0-9]/.test(newPassword)) score++;
      setPasswordStrength(Math.min(score, 4));
    } else {
      setPasswordStrength(0);
    }
  }, [newPassword]);

  const handleAvatarFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoURL(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
      if (displayName.trim() !== (profile?.displayName || user.displayName || '')) {
        updates.displayName = displayName.trim().slice(0, 120);
      }
      if (email.trim() !== (profile?.email || user.email || '')) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
          setError('Invalid email format.');
          setBusy(false);
          return;
        }
        await updateEmail(user, email.trim());
        updates.email = email.trim().slice(0, 180);
      }
      if (photoURL.trim() !== (profile?.photoURL || user.photoURL || '')) {
        await updateProfile(user, { photoURL: photoURL.trim().slice(0, 500) });
        updates.photoURL = photoURL.trim().slice(0, 500);
      }
      if (Object.keys(updates).length > 1) {
        await updateDoc(doc(db, 'users', user.uid), updates);
      }
      setSuccess('Profile updated successfully.');
      setTimeout(() => setSuccess(null), 2000);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') setError('This email is already in use.');
      else if (code === 'auth/requires-recent-login') setError('Please sign in again to change your email.');
      else setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSuccess(null);
    if (!currentPassword || newPassword.length < 8) {
      setError('Current password required; new password must be 8+ characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const cred = EmailAuthProvider.credential(user.email!, currentPassword);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSuccess('Password changed successfully.');
      setTimeout(() => setSuccess(null), 2000);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/wrong-password') setError('Current password is incorrect.');
      else if (code === 'auth/requires-recent-login') setError('Please sign in again to change your password.');
      else if (code === 'auth/weak-password') setError('New password is too weak.');
      else setError(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await sendEmailVerification(user);
      setSuccess('Verification email sent.');
      setTimeout(() => setSuccess(null), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    if (deleteConfirm !== 'DELETE') {
      setError('Type DELETE to confirm.');
      return;
    }
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'users', user.uid));
      await deleteUser(user);
      onShowToast('Account permanently deleted.');
      onClose();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        setError('Please sign in again to confirm account deletion.');
      } else {
        setError(err instanceof Error ? err.message : 'Deletion failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: typeof User }> = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'danger', label: 'Danger Zone', icon: AlertTriangle },
  ];

  const inputClasses = 'w-full px-4 py-3 bg-[#040d29] border border-[#1d4ed8]/60 rounded-xl text-[#f2f6ff] placeholder:text-[#6b8abf] text-sm outline-none focus:border-[#00d4ff] focus:ring-1 focus:ring-[#00d4ff] transition-all';
  const labelClasses = 'block text-xs font-semibold text-[#c8d3ea] mb-1.5';
  const strengthColors = ['bg-rose-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500'];

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#020817] relative overflow-hidden">
      <div className="absolute inset-0 bg-[conic-gradient(from_0deg_at_50%_50%,#00d4ff33,#ff00ff33,#00d4ff33)] animate-spin-slow opacity-20" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,#00d4ff11_0%,transparent_70%)]" />

      <div className="relative z-10 w-full max-w-2xl">
        <div className="ice-ring-card p-6 sm:p-8">
          {/* Header */}
          <div className="flex items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#07163f] border border-[#1ea0ff] grid place-items-center text-[#ffd958] shrink-0">
                <User className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#ffc928]">Playbeat Digital</p>
                <h1 className="text-xl font-extrabold text-[#f2f6ff] leading-tight">User Profile</h1>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full border border-[#1d4ed8]/60 grid place-items-center text-[#c8d3ea] hover:text-[#ffd958] hover:border-[#ffd958] cursor-pointer transition-all"
              aria-label="Close profile"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Tabs */}
          <div className="mb-6 border-b border-[#1d4ed8]/40">
            <nav className="flex gap-1 overflow-x-auto pb-1" aria-label="Profile sections">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => { setActiveTab(tab.id); setError(null); setSuccess(null); }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-2.5 text-sm font-bold rounded-t-xl transition-all cursor-pointer ${
                      isActive
                        ? 'text-[#ffd958] border-b-2 border-[#ffd958] bg-[#07163f]/50'
                        : 'text-[#9db4d8] hover:text-[#f2f6ff] hover:bg-[#07163f]/30'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-rose-500/15 border border-rose-500/50 p-3 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 p-3 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* Profile Tab */}
          {activeTab === 'profile' && (
            <form onSubmit={handleProfileSave} className="space-y-5">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#ffc928] mb-3 block">Basic Information</label>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="displayName" className={labelClasses}>Display Name</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#1ea0ff] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="displayName"
                        type="text"
                        value={displayName}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setDisplayName(e.target.value)}
                        placeholder="Your display name"
                        className={`${inputClasses} pl-10`}
                        autoComplete="name"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="email" className={labelClasses}>Email Address</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#1ea0ff] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className={`${inputClasses} pl-10`}
                        autoComplete="email"
                      />
                    </div>
                    {user && !user.emailVerified && (
                      <div className="mt-2 flex items-center gap-2">
                        <span className="text-[10.5px] text-amber-300 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Email not verified
                        </span>
                        <button
                          type="button"
                          onClick={handleResendVerification}
                          disabled={busy}
                          className="text-xs underline text-[#00d4ff] hover:text-[#ffd958] cursor-pointer disabled:opacity-50"
                        >
                          Resend
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#ffc928] mb-3 block">Avatar</label>
                <div className="flex items-center gap-4">
                  <div className="relative">
                    {photoURL ? (
                      <img src={photoURL} alt="Avatar" className="w-20 h-20 rounded-full object-cover border-2 border-[#ffd958]" />
                    ) : (
                      <div className="w-20 h-20 rounded-full bg-[#07163f] border-2 border-[#1ea0ff] grid place-items-center text-[#ffd958]">
                        <User className="w-10 h-10" />
                      </div>
                    )}
                    <label className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#00d4ff] grid place-items-center cursor-pointer hover:bg-[#00e5ff] transition-colors">
                      <input
                        type="file"
                        accept="image/*"
                        className="absolute inset-0 opacity-0 cursor-pointer"
                        onChange={handleAvatarFile}
                      />
                      <Save className="w-4 h-4 text-[#030a1f]" />
                    </label>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-[#f2f6ff]">Profile Photo</p>
                    <p className="text-xs text-[#9db4d8]">JPG or PNG, max 2MB. Recommended 256x256px.</p>
                    {photoURL && (
                      <button
                        type="button"
                        onClick={() => setPhotoURL('')}
                        className="mt-2 text-xs underline text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#ffc928] mb-3 block">Account Info</label>
                <div className="grid sm:grid-cols-2 gap-4 text-sm">
                  <div className="rounded-xl bg-[#040d29] border border-[#1d4ed8]/40 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#6b8abf]">Provider</p>
                    <p className="font-mono text-[#f2f6ff] capitalize">{profile?.provider || 'password'}</p>
                  </div>
                  <div className="rounded-xl bg-[#040d29] border border-[#1d4ed8]/40 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#6b8abf]">Role</p>
                    <p className="font-mono text-[#ffd958] capitalize">{profile?.role || 'customer'}</p>
                  </div>
                  <div className="rounded-xl bg-[#040d29] border border-[#1d4ed8]/40 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#6b8abf]">Member Since</p>
                    <p className="font-mono text-[#f2f6ff]">{profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString() : 'Unknown'}</p>
                  </div>
                  <div className="rounded-xl bg-[#040d29] border border-[#1d4ed8]/40 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#6b8abf]">Last Updated</p>
                    <p className="font-mono text-[#f2f6ff]">{profile?.updatedAt ? new Date(profile.updatedAt).toLocaleDateString() : 'Unknown'}</p>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="cp-btn cp-fill px-6"
                >
                  <Save className="w-4 h-4 mr-2" />
                  {busy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {/* Security Tab */}
          {activeTab === 'security' && (
            <form onSubmit={handlePasswordChange} className="space-y-5">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#ffc928] mb-3 block">Change Password</label>
                <div className="space-y-4">
                  <div>
                    <label htmlFor="currentPassword" className={labelClasses}>Current Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#1ea0ff] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="currentPassword"
                        type={showCurrentPassword ? 'text' : 'password'}
                        value={currentPassword}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        className={`${inputClasses} pl-10 pr-12`}
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6b8abf] hover:text-[#00d4ff] cursor-pointer"
                        aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                      >
                        {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="newPassword" className={labelClasses}>New Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#1ea0ff] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="newPassword"
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setNewPassword(e.target.value)}
                        placeholder="••••••••"
                        className={`${inputClasses} pl-10 pr-12`}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6b8abf] hover:text-[#00d4ff] cursor-pointer"
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {newPassword && (
                      <>
                        <div className="mt-1.5 h-1.5 rounded-full bg-[#020817] overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${strengthColors[passwordStrength - 1] || 'bg-transparent'}`}
                            style={{ width: `${(passwordStrength / 4) * 100}%` }}
                          />
                        </div>
                        <p className="text-[10px] text-[#6b8abf] mt-0.5">
                          {['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'][passwordStrength] || 'Enter a password'}
                        </p>
                      </>
                    )}
                  </div>

                  <div>
                    <label htmlFor="confirmNewPassword" className={labelClasses}>Confirm New Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#1ea0ff] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="confirmNewPassword"
                        type={showConfirmNewPassword ? 'text' : 'password'}
                        value={confirmNewPassword}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setConfirmNewPassword(e.target.value)}
                        placeholder="••••••••"
                        className={`${inputClasses} pl-10 pr-12`}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmNewPassword(!showConfirmNewPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6b8abf] hover:text-[#00d4ff] cursor-pointer"
                        aria-label={showConfirmNewPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {confirmNewPassword && newPassword !== confirmNewPassword && (
                      <p className="text-xs text-rose-300 mt-1">Passwords do not match</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={busy || !currentPassword || newPassword.length < 8 || newPassword !== confirmNewPassword}
                  className="cp-btn cp-fill px-6"
                >
                  <KeyRound className="w-4 h-4 mr-2" />
                  {busy ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}

          {/* Notifications Tab */}
          {activeTab === 'notifications' && (
            <div className="space-y-4">
              <label className="text-xs font-bold uppercase tracking-wider text-[#ffc928] mb-3 block">Notification Preferences</label>
              <p className="text-sm text-[#9db4d8] mb-5">Toggle how you&apos;d like to receive updates from Playbeat Digital. Preferences are stored locally in your browser.</p>

              <div className="space-y-3">
                {[
                  { id: 'email', label: 'Email Notifications', desc: 'Order confirmations, shipping updates, account alerts', value: notifyEmail, onChange: setNotifyEmail, icon: Mail },
                  { id: 'push', label: 'Push Notifications', desc: 'Real-time browser notifications for live events', value: notifyPush, onChange: setNotifyPush, icon: Bell },
                  { id: 'sms', label: 'SMS Alerts', desc: 'Important account security alerts via text message', value: notifySMS, onChange: setNotifySMS, icon: AlertCircle },
                  { id: 'marketing', label: 'Marketing Emails', desc: 'New products, sales, and Playbeat Digital news', value: notifyMarketing, onChange: setNotifyMarketing, icon: Package },
                ].map((item) => (
                  <label key={item.id} className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#040d29] border border-[#1d4ed8]/40 cursor-pointer hover:border-[#00d4ff]/50 transition-all">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#07163f] border border-[#1ea0ff] grid place-items-center text-[#ffd958] shrink-0">
                        <item.icon className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-semibold text-[#f2f6ff]">{item.label}</p>
                        <p className="text-xs text-[#9db4d8] mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.value}
                      onClick={() => { item.onChange(!item.value); saveNotificationPrefs(); }}
                      className={`relative w-11 h-6 rounded-full transition-all shrink-0 ${
                        item.value ? 'bg-[#00d4ff]' : 'bg-[#1d4ed8]/40'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                          item.value ? 'translate-x-full shadow-[0_0_8px_#00d4ff]' : 'shadow-sm'
                        }`}
                      />
                    </button>
                  </label>
                ))}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={saveNotificationPrefs}
                  disabled={busy}
                  className="cp-btn cp-glass px-6"
                >
                  <Save className="w-4 h-4 mr-2" />
                  {busy ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </div>
          )}

          {/* Danger Zone Tab */}
          {activeTab === 'danger' && (
            <div className="space-y-6">
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-rose-200">Danger Zone</p>
                    <p className="text-xs text-rose-300 mt-1">Once you delete your account, there is no going back. All your data, order history, LIVE TV watchlist, and preferences will be permanently erased.</p>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#ffc928] mb-3 block">Delete Account</label>
                <div className="space-y-4">
                  <p className="text-sm text-[#9db4d8]">To confirm, type <code className="font-mono bg-[#020817] px-1.5 py-0.5 rounded text-rose-300">DELETE</code> in the field below.</p>
                  <input
                    type="text"
                    value={deleteConfirm}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setDeleteConfirm(e.target.value)}
                    placeholder="Type DELETE to confirm"
                    className={`${inputClasses} font-mono tracking-wider text-center`}
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    disabled={busy || deleteConfirm !== 'DELETE'}
                    className="w-full cp-btn cp-danger"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    {busy ? 'Deleting...' : 'Delete My Account Permanently'}
                  </button>
                  <p className="text-[10px] text-center text-[#6b8abf]">This action is irreversible. Your account and all associated data will be permanently deleted.</p>
                </div>
              </div>

              <div className="pt-4 border-t border-[#1d4ed8]/40">
                <button
                  type="button"
                  onClick={() => { void signOutUser(); onClose(); }}
                  className="w-full cp-btn cp-outline"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Sign Out Instead
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}