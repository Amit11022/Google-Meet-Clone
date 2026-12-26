import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, LayoutDashboard } from 'lucide-react';
import { CanopyLogo } from './CanopyLogo';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/meeting';

interface NavbarProps {
  onOpenAuth: (mode?: 'login' | 'signup' | 'guest') => void;
}

/**
 * Shared top navigation bar for Landing and Dashboard pages.
 */
export const Navbar: React.FC<NavbarProps> = ({ onOpenAuth }) => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{ backgroundColor: 'var(--bg-glass)', borderColor: 'var(--border)' }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="inline-flex items-center focus-visible:rounded-lg">
          <CanopyLogo size={30} />
        </Link>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
          <a
            href="/#features"
            className="transition hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            Features
          </a>
          <a
            href="/#privacy"
            className="transition hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            Privacy
          </a>
          <Link
            to="/dashboard"
            className="transition hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            Dashboard
          </Link>
        </nav>

        <div className="flex items-center gap-2.5">
          <ThemeToggle />
          {user ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium btn-secondary cursor-pointer"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                Dashboard
              </button>
              <div
                className="w-9 h-9 rounded-full inline-flex items-center justify-center text-xs font-semibold"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                title={`${user.name}${user.role === 'guest' ? ' (Guest)' : ''}`}
              >
                {getInitials(user.name)}
              </div>
              <button
                type="button"
                onClick={signOut}
                aria-label="Sign out"
                title="Sign out"
                className="w-9 h-9 rounded-full inline-flex items-center justify-center btn-secondary cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 rounded-full text-sm font-semibold btn-primary cursor-pointer"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
