import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Mail, Lock, User, ArrowLeft, ArrowRight } from 'lucide-react';
import { useState, useRef, useEffect, FormEvent, ChangeEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, updatePassword, sendEmailVerification, deleteUser, reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { doc, setDoc, getDoc, deleteDoc } from 'firebase/firestore';
import { OperationType, handleFirestoreError } from '../lib/firebase';
import '../styles/auth-pages.css';

interface AuthPageProps {
  onShowToast: (msg: string) => void;
  onClose?: () => void;
  initialMode?: 'signin' | 'signup';
}

export function AuthPage({ onShowToast, onClose, initialMode = 'signup' }: AuthPageProps) {
  const { user: currentUser, closeAuthModal } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'> (initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState(0);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (emailRef.current) emailRef.current.focus();
  }, []);

  useEffect(() => {
    if (mode !== 'signup') return;
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[a-z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    setPasswordStrength(Math.min(score, 4));
  }, [password, mode]);

  const validateEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (mode === 'forgot') {
      if (!validateEmail(email)) {
        setError('Enter a valid email address.');
        return;
      }
      setBusy(true);
      try {
        await sendPasswordResetEmail(auth, email);
        setSuccess('Password reset email sent. Check your inbox.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not send reset email.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!validateEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (mode === 'signup' && displayName.trim().length < 2) {
      setError('Enter a display name (at least 2 characters).');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await sendEmailVerification(cred.user);
        const userPath = `users/${cred.user.uid}`;
        const nowIso = new Date().toISOString();
        const profile = {
          uid: cred.user.uid,
          displayName: displayName.trim().slice(0, 120),
          email: cred.user.email?.slice(0, 180) || '',
          phoneNumber: '',
          photoURL: '',
          provider: 'password',
          role: 'customer' as const,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await setDoc(doc(db, 'users', cred.user.uid), profile);
        setSuccess('Account created! Please verify your email, then sign in.');
        setTimeout(() => setMode('signin'), 2500);
      } else {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        if (!cred.user.emailVerified) {
          await sendEmailVerification(cred.user);
          setError('Email not verified. A new verification link has been sent.');
          return;
        }
        onShowToast(`Welcome back, ${cred.user.displayName || 'Player'}!`);
        closeAuthModal();
        onClose?.();
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') setError('An account with this email already exists. Try signing in.');
      else if (code === 'auth/invalid-email') setError('Invalid email address.');
      else if (code === 'auth/weak-password') setError('Password is too weak. Use 8+ chars with mixed case, numbers, symbols.');
      else if (code === 'auth/user-not-found' || code === 'auth/wrong-password') setError('Invalid email or password.');
      else if (code === 'auth/too-many-requests') setError('Too many attempts. Please wait a moment.');
      else setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!currentUser) return;
    setBusy(true);
    try {
      await sendEmailVerification(currentUser);
      onShowToast('Verification email resent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!currentUser) return;
    if (!window.confirm('This will permanently delete your account and all data. This cannot be undone. Continue?')) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'users', currentUser.uid));
      await deleteUser(currentUser);
      onShowToast('Account deleted.');
      closeAuthModal();
      onClose?.();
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

  const inputClasses = 'w-full px-4 py-3 bg-[#040d29] border border-[#1d4ed8]/60 rounded-xl text-[#f2f6ff] placeholder:text-[#6b8abf] text-sm outline-none focus:border-[#00d4ff] focus:ring-1 focus:ring-[#00d4ff] transition-all';
  const labelClasses = 'block text-xs font-semibold text-[#c8d3ea] mb-1.5';
  const errorClasses = 'text-xs text-rose-300 mt-1';
  const strengthColors = ['bg-rose-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500'];

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#020817] relative overflow-hidden">
      <div className="absolute inset-0 bg-[conic-gradient(from_0deg_at_50%_50%,#00d4ff33,#ff00ff33,#00d4ff33)] animate-spin-slow opacity-20" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,#00d4ff11_0%,transparent_70%)]" />

      <div className="relative z-10 w-full max-w-md">
        <div className="ice-ring-card p-6 sm:p-8">
          {/* Back button */}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#9db4d8] hover:text-[#00d4ff] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Storefront
            </button>
          )}

          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-[#07163f] border border-[#1ea0ff] grid place-items-center text-[#ffd958] shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#ffc928]">Playbeat Digital</p>
              <h1 className="text-xl font-extrabold text-[#f2f6ff] leading-tight">
                {mode === 'signup' ? 'Create Your Account' : mode === 'signin' ? 'Welcome Back' : 'Reset Password'}
              </h1>
            </div>
          </div>

          {/* Mode Switch */}
          {mode !== 'forgot' && (
            <div className="mb-6 grid grid-cols-2 rounded-full border border-[#1d4ed8]/60 bg-[#040d29] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(null); setSuccess(null); }}
                className={`h-9 rounded-full transition-all cursor-pointer ${
                  mode === 'signup' ? 'bg-[#ffd958] text-[#030a1f] shadow-[0_0_12px_#ffd95880]' : 'text-[#c8d3ea] hover:text-white'
                }`}
              >
                Sign Up
              </button>
              <button
                type="button"
                onClick={() => { setMode('signin'); setError(null); setSuccess(null); }}
                className={`h-9 rounded-full transition-all cursor-pointer ${
                  mode === 'signin' ? 'bg-[#1ea0ff] text-[#030a1f] shadow-[0_0_12px_#1ea0ff80]' : 'text-[#c8d3ea] hover:text-white'
                }`}
              >
                Sign In
              </button>
            </div>
          )}

          {mode === 'signin' && (
            <button
              type="button"
              onClick={() => { setMode('forgot'); setError(null); setSuccess(null); }}
              className="mb-4 block text-right text-xs underline text-[#00d4ff] hover:text-[#ffd958] cursor-pointer"
            >
              Forgot password?
            </button>
          )}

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

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode !== 'forgot' && (
              <>
                {mode === 'signup' && (
                  <div>
                    <label htmlFor="displayName" className={labelClasses}>Display Name</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#1ea0ff] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="displayName"
                        type="text"
                        required
                        value={displayName}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setDisplayName(e.target.value)}
                        placeholder="Your display name"
                        className={`${inputClasses} pl-10`}
                        autoComplete="name"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="email" className={labelClasses}>Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#1ea0ff] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      ref={emailRef}
                      id="email"
                      type="email"
                      required
                      value={email}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={`${inputClasses} pl-10`}
                      autoComplete={mode === 'signup' ? 'email' : 'username'}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="password" className={labelClasses}>Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#1ea0ff] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      ref={passwordRef}
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`${inputClasses} pl-10 pr-12`}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6b8abf] hover:text-[#00d4ff] cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {mode === 'signup' && (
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

                {mode === 'signup' && (
                  <div>
                    <label htmlFor="confirmPassword" className={labelClasses}>Confirm Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#1ea0ff] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className={`${inputClasses} pl-10 pr-12`}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6b8abf] hover:text-[#00d4ff] cursor-pointer"
                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {confirmPassword && password !== confirmPassword && (
                      <p className={errorClasses}>Passwords do not match</p>
                    )}
                  </div>
                )}
              </>
            )}

            {mode === 'forgot' && (
              <div>
                <label htmlFor="email" className={labelClasses}>Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#1ea0ff] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={emailRef}
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={`${inputClasses} pl-10`}
                    autoComplete="email"
                  />
                </div>
                <p className="text-[10.5px] text-[#6b8abf] mt-1">We&apos;ll send a password reset link to this email.</p>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className={`w-full h-11 rounded-xl font-bold text-sm transition-all ${
                mode === 'signup'
                  ? 'bg-gradient-to-r from-[#00d4ff] to-[#7c3aed] text-[#030a1f] hover:from-[#00e5ff] hover:to-[#8b5cf6] shadow-[0_0_20px_#00d4ff66]'
                  : mode === 'signin'
                    ? 'bg-[#1ea0ff] text-[#030a1f] hover:bg-[#2eb0ff] shadow-[0_0_20px_#1ea0ff66]'
                    : 'bg-gradient-to-r from-rose-500 to-rose-600 text-white hover:from-rose-400 hover:to-rose-500 shadow-[0_0_20px_#f43f5e66]'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  {mode === 'signup' ? 'Creating Account...' : mode === 'signin' ? 'Signing In...' : 'Sending...'}
                </>
              ) : (
                mode === 'signup' ? 'Create Account' : mode === 'signin' ? 'Sign In' : 'Send Reset Link'
              )}
            </button>
          </form>

          {/* Email verification notice */}
          {mode === 'signin' && currentUser && !currentUser.emailVerified && (
            <div className="mt-4 rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs text-amber-200 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                Email not verified. <button onClick={handleResendVerification} disabled={busy} className="underline font-bold hover:text-[#ffd958] cursor-pointer">Resend verification</button>
              </span>
            </div>
          )}

          {/* Divider */}
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-[#1d4ed8]/40" />
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#9eb2db]">Or continue with</span>
            <span className="h-px flex-1 bg-[#1d4ed8]/40" />
          </div>

          {/* OAuth Providers */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => { /* Google handled in AuthModal */ }}
              className="h-10 rounded-xl bg-white text-[#0f172a] hover:bg-slate-100 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24Z"/><path fill="#FBBC05" d="M5.2 14.2c-.2-.7-.4-1.5-.4-2.2s.1-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4-3.1Z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3.1c1-2.9 3.6-5 6.8-5Z"/></svg>
              <span>Google</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => { /* Facebook handled in AuthModal */ }}
              className="h-10 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M13.6 22v-8.2h2.8l.4-3.3h-3.2V8.4c0-.9.3-1.6 1.6-1.6h1.8V3.9c-.3 0-1.4-.1-2.6-.1-2.6 0-4.3 1.6-4.3 4.4v2.3H7.2v3.3h2.9V22h3.5Z"/></svg>
              <span>Facebook</span>
            </button>
          </div>

          <p className="mt-5 text-center text-[10.5px] text-[#9eb2db] leading-relaxed">
            Secured by Firebase Authentication. Your profile &amp; LIVE TV watchlist sync privately to your account.
          </p>
        </div>
      </div>
    </div>
  );
}