import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Video,
  Keyboard,
  Copy,
  Check,
  Clock,
  Users,
  ArrowUpRight,
  Plus,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { MOCK_MEETINGS } from '../data/mock';
import { generateMeetingCode, normalizeMeetingCode } from '../utils/meeting';

interface DashboardPageProps {
  onOpenAuth: (mode?: 'login' | 'signup' | 'guest') => void;
}

/**
 * Home dashboard for creating instant meetings, joining by code,
 * and revisiting upcoming or recent rooms.
 */
export const DashboardPage: React.FC<DashboardPageProps> = ({ onOpenAuth }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [joinInput, setJoinInput] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [waitingRoomDefault, setWaitingRoomDefault] = useState(true);

  const handleCreateInstant = () => {
    const code = generateMeetingCode();
    navigate(`/lobby/${code}`, { state: { isCreator: true, waitingRoom: waitingRoomDefault } });
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeMeetingCode(joinInput);
    if (!code) return;
    navigate(`/lobby/${code}`);
  };

  const copyLink = async (code: string) => {
    const url = `${window.location.origin}/lobby/${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Clipboard API may be unavailable on non-secure origins
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar onOpenAuth={onOpenAuth} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold">
              {user ? `Good to see you, ${user.name.split(' ')[0]}` : 'Your meeting space'}
            </h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
              Start an instant room, join by link, or jump back into a recent call.
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 rounded-xl text-sm font-medium btn-secondary cursor-pointer self-start sm:self-auto"
            >
              Sign in to save rooms
            </button>
          )}
        </div>

        {/* Quick actions */}
        <section className="mt-8 grid md:grid-cols-2 gap-5">
          <div className="rounded-2xl p-6 surface-card flex flex-col justify-between">
            <div>
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Video className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold">Start a new meeting</h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                Creates a private room code you can share right away (up to 6 participants).
              </p>

              <label className="mt-4 inline-flex items-center gap-2.5 text-sm cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={waitingRoomDefault}
                  onChange={(e) => setWaitingRoomDefault(e.target.checked)}
                  className="w-4 h-4 accent-[#14634d]"
                />
                <span style={{ color: 'var(--text-muted)' }}>
                  Enable waiting room for guests
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={handleCreateInstant}
              className="mt-6 w-full sm:w-auto self-start inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold btn-primary cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New instant meeting
            </button>
          </div>

          <div className="rounded-2xl p-6 surface-card flex flex-col justify-between">
            <div>
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text)' }}
              >
                <Keyboard className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold">Join with a code</h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                Paste a full invite URL or type a three-part room code like{' '}
                <span className="font-mono-code">fern-418-cove</span>.
              </p>
            </div>

            <form onSubmit={handleJoin} className="mt-6 flex gap-2">
              <input
                type="text"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value)}
                placeholder="fern-418-cove"
                aria-label="Room code"
                className="flex-1 rounded-xl px-3.5 py-2.5 text-sm input-field"
              />
              <button
                type="submit"
                disabled={!joinInput.trim()}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold btn-primary cursor-pointer"
              >
                Join
              </button>
            </form>
          </div>
        </section>

        {/* Meetings list (mock data in Phase 2) */}
        <section className="mt-10">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold">Upcoming &amp; recent rooms</h2>
            <span
              className="text-xs px-2.5 py-1 rounded-full"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
            >
              Sample schedule
            </span>
          </div>

          <div className="rounded-2xl overflow-hidden surface-card divide-y" style={{ borderColor: 'var(--border)' }}>
            {MOCK_MEETINGS.map((meeting) => (
              <div
                key={meeting.code}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-semibold truncate">
                      {meeting.title}
                    </h3>
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full capitalize"
                      style={{
                        backgroundColor:
                          meeting.status === 'upcoming' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        color: meeting.status === 'upcoming' ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      {meeting.status}
                    </span>
                  </div>
                  <div
                    className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {meeting.timeLabel}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {meeting.participantsCount} people
                    </span>
                    <span className="font-mono-code">{meeting.code}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyLink(meeting.code)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium btn-secondary cursor-pointer"
                  >
                    {copiedCode === meeting.code ? (
                      <>
                        <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy link
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/lobby/${meeting.code}`)}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-semibold btn-primary cursor-pointer"
                  >
                    Open
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
