import { useId, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { cn } from '../../lib/cn';
import { Button } from './Button';
import { Modal } from './Modal';

type AuthMode = 'signin' | 'signup' | 'reset';

export function AuthModal() {
  const {
    authModalOpen,
    closeAuthModal,
    signIn,
    signInWithGoogle,
    signUp,
    resetPassword,
  } = useAuth();
  const [googleLoading, setGoogleLoading] = useState(false);
  const { pushToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signIn(trimmedEmail, password);
        if (res.error) {
          setError(res.error);
        } else {
          pushToast({
            title: 'Signed in & syncing',
            description: 'Your phone and laptop data will now stay in sync.',
            variant: 'success',
          });
          setPassword('');
        }
      } else if (mode === 'signup') {
        const res = await signUp(
          trimmedEmail,
          password,
          displayName.trim() || undefined
        );
        if (res.error) {
          setError(res.error);
        } else if (res.needsEmailConfirmation) {
          setNotice(
            'Account created! Check your email inbox and click the confirmation link, then sign in here.'
          );
          setDisplayName('');
          setPassword('');
        } else {
          pushToast({
            title: 'Account created & synced',
            description: 'Sign in with this same account on your phone too.',
            variant: 'success',
          });
          setDisplayName('');
          setPassword('');
        }
      } else {
        const res = await resetPassword(trimmedEmail);
        if (res.error) {
          setError(res.error);
        } else {
          setNotice(
            'Password reset email sent. Check your inbox to choose a new password.'
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={authModalOpen}
      onClose={closeAuthModal}
      title={
        mode === 'signin'
          ? 'Sign in to sync devices'
          : mode === 'signup'
            ? 'Create cloud sync account'
            : 'Reset password'
      }
      subtitle="Use the same account on your phone and laptop. Local offline scores are automatically merged when you sign in."
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        {/* Cloud feature badge */}
        <div className="flex items-center gap-2.5 rounded-2xl bg-[var(--cat-study-soft)] border border-[var(--cat-study)]/25 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
          <Cloud className="w-4 h-4 text-[var(--cat-study)] shrink-0" />
          <span>
            Encrypted Supabase Postgres with Row Level Security — only your account can read or write your data.
          </span>
        </div>

        {/* Mode Tabs */}
        {mode !== 'reset' && (
          <>
            <button
              type="button"
              disabled={googleLoading || submitting}
              onClick={async () => {
                setError(null);
                setGoogleLoading(true);
                const res = await signInWithGoogle();
                if (res.error) {
                  setError(res.error);
                  setGoogleLoading(false);
                }
              }}
              className="w-full h-11 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-card-hover)] text-sm font-medium text-[var(--text-primary)] flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
              )}
              Continue with Google
            </button>

            <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
              <div className="flex-1 h-px bg-[var(--border-subtle)]" />
              <span>or use email</span>
              <div className="flex-1 h-px bg-[var(--border-subtle)]" />
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={cn(
                'h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                mode === 'signin'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={cn(
                'h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                mode === 'signup'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
            >
              Create Account
            </button>
          </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <div>
              <label
                htmlFor={nameId}
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Display Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id={nameId}
                  type="text"
                  autoComplete="name"
                  maxLength={40}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="What should we call you?"
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor={emailId}
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 pl-9 pr-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor={passwordId}
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  Password
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-[11px] text-[var(--cat-study)] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id={passwordId}
                  type={showPass ? 'text' : 'password'}
                  autoComplete={
                    mode === 'signin' ? 'current-password' : 'new-password'
                  }
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full h-11 pl-9 pr-10 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showPass ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--negative-border)] bg-[var(--negative-soft)] px-3 py-2.5 text-xs text-[var(--negative)]"
            >
              {error}
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-[var(--positive-border)] bg-[var(--positive-soft)] px-3 py-2.5 text-xs text-[var(--positive)]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <Button
            type="submit"
            variant="positive"
            size="lg"
            className="w-full"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {mode === 'signin'
                  ? 'Signing in…'
                  : mode === 'signup'
                    ? 'Creating account…'
                    : 'Sending link…'}
              </>
            ) : mode === 'signin' ? (
              'Sign In & Sync'
            ) : mode === 'signup' ? (
              'Create Account & Sync'
            ) : (
              'Send Reset Email'
            )}
          </Button>
        </form>

        {mode === 'reset' && (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="w-full text-center text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Back to Sign In
          </button>
        )}
      </div>
    </Modal>
  );
}
