import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, LayoutDashboard } from 'lucide-react';
import { MeetingPointLogo } from './MeetingPointLogo';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { formatHeaderDateTime, getInitials } from '../utils/meeting';

interface NavbarProps {
  onOpenAuth: (mode?: 'login' | 'signup' | 'guest') => void;
}

/**
 * Google Meet-inspired top header: logo on the left, live date/time clock,
 * quick Dashboard link, theme toggle, and account controls on the right.
 */
export const Navbar: React.FC<NavbarProps> = ({ onOpenAuth }) => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <header
      className="sticky top-0 z-40 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 border-b backdrop-blur-md"
      style={{ backgroundColor: 'var(--bg-glass)', borderColor: 'transparent' }}
    >
      <Link to="/" className="inline-flex items-center focus-visible:rounded-lg shrink-0">
        <MeetingPointLogo size={30} />
      </Link>

      <div className="flex items-center gap-2 sm:gap-3">
        <span
          className="hidden md:inline-block text-[15px] tabular-nums pr-2"
          style={{ color: 'var(--text-muted)' }}
        >
          {formatHeaderDateTime(now)}
        </span>

        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium hover:bg-[var(--bg-subtle)] transition cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
        >
          <LayoutDashboard className="w-4 h-4" />
          Meetings
        </button>

        <ThemeToggle />

        {user ? (
          <div className="flex items-center gap-1.5 pl-1">
            <div
              className="w-9 h-9 rounded-full inline-flex items-center justify-center text-xs font-semibold text-white shrink-0"
              style={{ backgroundColor: 'var(--accent)' }}
              title={`${user.name}${user.role === 'guest' ? ' (Guest)' : ''}`}
            >
              {getInitials(user.name)}
            </div>
            <button
              type="button"
              onClick={signOut}
              aria-label="Sign out"
              title="Sign out"
              className="w-9 h-9 rounded-full inline-flex items-center justify-center hover:bg-[var(--bg-subtle)] transition cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="px-4 py-2 rounded-full text-sm font-medium btn-primary cursor-pointer"
          >
            Sign in
          </button>
        )}
      </div>
    </header>
  );
};
