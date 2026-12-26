import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Video,
  Keyboard,
  Copy,
  Check,
  Clock,
  Users,
  Plus,
} from 'lucide-react';
import type { MeetingDTO } from '@meeting-point/shared';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { generateMeetingCode, normalizeMeetingCode } from '../utils/meeting';

interface DashboardPageProps {
  onOpenAuth: (mode?: 'login' | 'signup' | 'guest') => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onOpenAuth }) => {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [joinInput, setJoinInput] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [waitingRoomDefault, setWaitingRoomDefault] = useState(true);
  const [meetings, setMeetings] = useState<MeetingDTO[]>([]);
  const [loadingMeetings, setLoadingMeetings] = useState(false);

  // Load real hosted meetings from MongoDB when signed in
  useEffect(() => {
    if (!token) {
      setMeetings([]);
      return;
    }
    let cancelled = false;
    setLoadingMeetings(true);
    api
      .listMeetings(token)
      .then((res) => {
        if (!cancelled) setMeetings(res.meetings);
      })
      .catch(() => {
        if (!cancelled) setMeetings([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMeetings(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleCreateInstant = async () => {
    if (token) {
      try {
        const res = await api.createMeeting(token, {
          title: 'Instant Meeting',
          waitingRoomEnabled: waitingRoomDefault,
        });
        navigate(`/lobby/${res.meeting.code}`, {
          state: { isCreator: true, waitingRoom: res.meeting.waitingRoomEnabled },
        });
        return;
      } catch {
        // Fall back to generating a code locally; server auto-creates on join
      }
    }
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
      // Clipboard unavailable
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar onOpenAuth={onOpenAuth} />

      <main className="flex-1 max-w-[1120px] w-full mx-auto px-6 py-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-normal">
              {user ? `Welcome, ${user.name.split(' ')[0]}` : 'Meetings'}
            </h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
              Create an instant room, join with a code, or reopen one of your saved rooms.
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 rounded-full text-sm font-medium btn-secondary cursor-pointer self-start sm:self-auto"
            >
              Sign in
            </button>
          )}
        </div>

        <section className="mt-8 grid md:grid-cols-2 gap-5">
          <div className="rounded-3xl p-6 surface-card flex flex-col justify-between">
            <div>
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center mb-4"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Video className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-medium">New meeting</h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                Get a shareable link for up to 6 participants.
              </p>

              <label className="mt-4 inline-flex items-center gap-2.5 text-sm cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={waitingRoomDefault}
                  onChange={(e) => setWaitingRoomDefault(e.target.checked)}
                  className="w-4 h-4 accent-[#1d5fe6]"
                />
                <span style={{ color: 'var(--text-muted)' }}>
                  Ask to join (waiting room for guests)
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={handleCreateInstant}
              className="mt-6 self-start inline-flex items-center gap-2 px-5 h-11 rounded-full text-sm font-medium btn-primary cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Start an instant meeting
            </button>
          </div>

          <div className="rounded-3xl p-6 surface-card flex flex-col justify-between">
            <div>
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center mb-4"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text)' }}
              >
                <Keyboard className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-medium">Join with a code or link</h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                Example: <span className="font-mono-code">kpm-qzrt-vbn</span>
              </p>
            </div>

            <form onSubmit={handleJoin} className="mt-6 flex items-center gap-2">
              <input
                type="text"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value)}
                placeholder="Enter a code or link"
                aria-label="Room code"
                className="flex-1 h-11 rounded-md px-3.5 text-sm input-field"
              />
              <button
                type="submit"
                disabled={!joinInput.trim()}
                className="h-11 px-5 rounded-full text-sm font-medium btn-primary cursor-pointer"
              >
                Join
              </button>
            </form>
          </div>
        </section>

        {/* Meetings list backed by MongoDB */}
        <section className="mt-10">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-medium">Your meetings</h2>
          </div>

          <div className="rounded-2xl overflow-hidden surface-card divide-y" style={{ borderColor: 'var(--border)' }}>
            {!user ? (
              <div className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                Sign in or create a meeting as a guest to see your room history here.
              </div>
            ) : loadingMeetings ? (
              <div className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                Loading your meetings…
              </div>
            ) : meetings.length === 0 ? (
              <div className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                No meetings yet. Click <strong>Start an instant meeting</strong> above to create your first room.
              </div>
            ) : (
              meetings.map((meeting) => (
                <div
                  key={meeting.code}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--bg-subtle)] transition"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-medium truncate">{meeting.title}</h3>
                      {meeting.waitingRoomEnabled && (
                        <span
                          className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          Waiting room
                        </span>
                      )}
                    </div>
                    <div
                      className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(meeting.createdAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        Max {meeting.maxParticipants}
                      </span>
                      <span className="font-mono-code">{meeting.code}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyLink(meeting.code)}
                      className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full text-xs font-medium btn-secondary cursor-pointer"
                    >
                      {copiedCode === meeting.code ? (
                        <>
                          <Check className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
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
                      className="px-4 h-9 rounded-full text-xs font-medium btn-primary cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
