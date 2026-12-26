import React, { useEffect, useState } from 'react';
import { X, Mail, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CanopyLogo } from './CanopyLogo';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'signup' | 'guest';
  onClose: () => void;
  onSuccess?: () => void;
}

/**
 * Unified Auth modal supporting email sign-in / sign-up (demo in Phase 2,
 * JWT + MongoDB in Phase 3) and instant guest join by display name.
 */
export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode = 'login',
  onClose,
  onSuccess,
}) => {
  const { signInDemo, joinAsGuest } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup' | 'guest'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode, isOpen]);

  // Close on Escape key for keyboard accessibility
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'guest') {
      if (name.trim().length < 2) {
        setError('Please enter a display name (at least 2 characters).');
        return;
      }
      joinAsGuest(name);
      onSuccess?.();
      onClose();
      return;
    }

    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && name.trim().length < 2) {
      setError('Please enter your name.');
      return;
    }

    signInDemo(name || email.split('@')[0], email);
    onSuccess?.();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl p-6 sm:p-7 surface-card animate-fade-in"
        style={{ boxShadow: 'var(--shadow-lg)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign-in dialog"
          className="absolute top-4 right-4 w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-[var(--bg-subtle)] cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mb-5">
          <CanopyLogo size={28} />
          <h2 id="auth-modal-title" className="mt-4 text-xl font-bold">
            {mode === 'login' && 'Welcome back'}
            {mode === 'signup' && 'Create your account'}
            {mode === 'guest' && 'Join as a guest'}
          </h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
            {mode === 'guest'
              ? 'No account needed — enter how others should see you.'
              : 'Preview mode: real JWT + MongoDB auth connects in Phase 3.'}
          </p>
        </div>

        {/* Mode switcher tabs */}
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-xl mb-5 text-sm font-medium"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
          role="tablist"
        >
          {(['login', 'signup', 'guest'] as const).map((tab) => {
            const active = mode === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(tab);
                  setError('');
                }}
                className="py-1.5 rounded-lg transition cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--text)' : 'var(--text-muted)',
                  boxShadow: active ? 'var(--shadow-sm)' : 'none',
                }}
              >
                {tab === 'login' ? 'Sign in' : tab === 'signup' ? 'Sign up' : 'Guest'}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {(mode === 'signup' || mode === 'guest') && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium mb-1">
                Display name
              </label>
              <div className="relative">
                <UserRound
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-subtle)' }}
                />
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  autoComplete="name"
                  className="w-full rounded-xl py-2.5 pl-9 pr-3 text-sm input-field"
                />
              </div>
            </div>
          )}

          {mode !== 'guest' && (
            <>
              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium mb-1">
                  Email
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--text-subtle)' }}
                  />
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full rounded-xl py-2.5 pl-9 pr-3 text-sm input-field"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium mb-1">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full rounded-xl py-2.5 px-3 text-sm input-field"
                />
              </div>
            </>
          )}

          {error && (
            <p
              role="alert"
              className="text-xs font-medium px-3 py-2 rounded-lg"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-xl py-2.5 text-sm font-semibold btn-primary cursor-pointer"
          >
            {mode === 'login' && 'Sign in'}
            {mode === 'signup' && 'Create account'}
            {mode === 'guest' && 'Continue as guest'}
          </button>
        </form>
      </div>
    </div>
  );
};
