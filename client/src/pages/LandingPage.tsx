import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Video,
  Keyboard,
  ShieldCheck,
  ScreenShare,
  MessageSquare,
  Paperclip,
  Disc,
  Users,
  ArrowRight,
  Mic,
  MicOff,
  Lock,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CanopyLogo } from '../components/CanopyLogo';
import { generateMeetingCode, normalizeMeetingCode } from '../utils/meeting';

interface LandingPageProps {
  onOpenAuth: (mode?: 'login' | 'signup' | 'guest') => void;
}

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Direct & encrypted',
    description:
      'Peer-to-peer WebRTC media uses mandatory DTLS-SRTP encryption so calls flow directly between browsers.',
  },
  {
    icon: ScreenShare,
    title: 'Crisp screen sharing',
    description:
      'Share a window, tab, or display with instant track replacement and a focused presentation stage.',
  },
  {
    icon: Paperclip,
    title: 'Private file transfer',
    description:
      'Send files directly over RTCDataChannel with live progress, backpressure control, and safety prompts.',
  },
  {
    icon: Users,
    title: 'Waiting room & host controls',
    description:
      'Admit guests, request mutes, and keep small-group rooms (up to 6 peers) calm and well-moderated.',
  },
  {
    icon: MessageSquare,
    title: 'Focused in-room chat',
    description:
      'Clean, XSS-safe messaging with unread indicators, timestamps, and zero clutter beside the video stage.',
  },
  {
    icon: Disc,
    title: 'Transparent recording',
    description:
      'Hosts can record meetings locally to WebM while every participant sees a clear recording indicator.',
  },
];

/**
 * Canopy Landing Page:
 * - Clean editorial hero with "New meeting" and "Join with code"
 * - Realistic interactive preview card (no stock image needed)
 * - Feature grid, privacy/architecture note, and footer
 */
export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuth }) => {
  const navigate = useNavigate();
  const [joinCode, setJoinCode] = useState('');
  const [codeError, setCodeError] = useState('');

  const handleNewMeeting = () => {
    const code = generateMeetingCode();
    navigate(`/lobby/${code}`, { state: { isCreator: true } });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeMeetingCode(joinCode);
    if (!code || code.length < 3) {
      setCodeError('Enter a valid meeting code or paste an invite link.');
      return;
    }
    setCodeError('');
    navigate(`/lobby/${code}`);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar onOpenAuth={onOpenAuth} />

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-20 lg:pt-22 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            <div className="lg:col-span-6 animate-fade-in">
              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold leading-[1.08] tracking-tight">
                Unhurried video meetings, built for clarity.
              </h1>
              <p
                className="mt-5 text-base sm:text-lg leading-relaxed max-w-xl"
                style={{ color: 'var(--text-muted)' }}
              >
                Gather small teams of up to six under one private roof — native WebRTC video,
                screen sharing, chat, peer-to-peer file transfers, and host recording with zero
                bloat.
              </p>

              {/* Primary CTA row */}
              <div className="mt-8 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <button
                  type="button"
                  onClick={handleNewMeeting}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-semibold btn-primary cursor-pointer shrink-0"
                >
                  <Video className="w-4 h-4" />
                  New meeting
                </button>

                <form
                  onSubmit={handleJoinSubmit}
                  className="flex flex-1 gap-2 max-w-md"
                  noValidate
                >
                  <div className="relative flex-1">
                    <Keyboard
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--text-subtle)' }}
                    />
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => {
                        setJoinCode(e.target.value);
                        if (codeError) setCodeError('');
                      }}
                      placeholder="Enter code or link"
                      aria-label="Meeting code or invite link"
                      className="w-full rounded-xl py-3.5 pl-10 pr-3 text-sm input-field"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-3.5 rounded-xl text-sm font-semibold btn-secondary cursor-pointer inline-flex items-center gap-1 shrink-0"
                  >
                    Join
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>

              {codeError && (
                <p
                  role="alert"
                  className="mt-2.5 text-xs font-medium"
                  style={{ color: 'var(--danger)' }}
                >
                  {codeError}
                </p>
              )}

              <p className="mt-5 text-xs" style={{ color: 'var(--text-subtle)' }}>
                No install required · Join as a guest in seconds ·{' '}
                <button
                  type="button"
                  onClick={() => onOpenAuth('guest')}
                  className="underline underline-offset-2 hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  Continue as guest
                </button>
              </p>
            </div>

            {/* Right: Crafted meeting room preview */}
            <div className="lg:col-span-6 animate-fade-in">
              <div
                className="rounded-2xl p-4 sm:p-5 border"
                style={{
                  backgroundColor: 'var(--stage-bg)',
                  borderColor: 'var(--stage-border)',
                  boxShadow: 'var(--shadow-lg)',
                }}
                aria-hidden="true"
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#42b894]" />
                    <span className="font-mono-code text-xs text-[#9aa8a1]">fern-418-cove</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#1f2d27] text-[#cfe5dc]">
                    <Lock className="w-3 h-3 text-[#42b894]" />
                    DTLS-SRTP
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    { name: 'Maya Patel', initials: 'MP', bg: '#215344', speaking: true, muted: false },
                    { name: 'Liam O’Connor', initials: 'LO', bg: '#2e4756', speaking: false, muted: true },
                    { name: 'Hana Takahashi', initials: 'HT', bg: '#6c4932', speaking: false, muted: false },
                    { name: 'You (Host)', initials: 'YO', bg: '#1b3a30', speaking: false, muted: false },
                  ].map((tile) => (
                    <div
                      key={tile.name}
                      className="relative aspect-[16/10] rounded-xl flex items-center justify-center overflow-hidden"
                      style={{
                        backgroundColor: 'var(--stage-surface)',
                        boxShadow: tile.speaking ? 'inset 0 0 0 2px #42b894' : 'inset 0 0 0 1px #26332e',
                      }}
                    >
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center font-display font-bold text-sm text-[#f1f4f2]"
                        style={{ backgroundColor: tile.bg }}
                      >
                        {tile.initials}
                      </div>
                      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px] text-[#e7eeea]">
                        <span className="px-2 py-0.5 rounded-md bg-black/45 backdrop-blur-xs truncate">
                          {tile.name}
                        </span>
                        <span className="w-5 h-5 rounded-full bg-black/45 flex items-center justify-center shrink-0">
                          {tile.muted ? (
                            <MicOff className="w-3 h-3 text-[#e05d50]" />
                          ) : (
                            <Mic className="w-3 h-3 text-[#42b894]" />
                          )}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Decorative control bar */}
                <div className="mt-4 flex items-center justify-center gap-2">
                  <div className="h-8 w-8 rounded-full bg-[#24322c]" />
                  <div className="h-8 w-8 rounded-full bg-[#24322c]" />
                  <div className="h-8 w-8 rounded-full bg-[#24322c]" />
                  <div className="h-8 px-3.5 rounded-full bg-[#b9382c] text-white text-[11px] font-medium flex items-center">
                    Leave
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section
          id="features"
          className="border-t py-20"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold">
                Everything a small team needs, nothing it doesn’t
              </h2>
              <p className="mt-3 text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
                Built on native browser WebRTC APIs with clean module boundaries so you can inspect
                every handshake — or swap in an SFU later.
              </p>
            </div>

            <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <article key={title} className="rounded-2xl p-6 surface-card">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Privacy / Architecture strip */}
        <section id="privacy" className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
          <div className="rounded-2xl p-8 sm:p-10 surface-card grid md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-8">
              <h2 className="text-2xl font-bold">Direct peer-to-peer privacy by design</h2>
              <p className="mt-2.5 text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                In mesh mode, audio, video, and file chunks travel directly between browsers over
                DTLS-SRTP and DTLS-SCTP. The signaling server handles only room setup, waiting-room
                approvals, and host permission checks — never your raw media.
              </p>
            </div>
            <div className="md:col-span-4 flex md:justify-end">
              <button
                type="button"
                onClick={handleNewMeeting}
                className="px-5 py-3 rounded-xl text-sm font-semibold btn-primary cursor-pointer inline-flex items-center gap-2"
              >
                Start a room
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t py-8" style={{ borderColor: 'var(--border)' }}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs" style={{ color: 'var(--text-subtle)' }}>
          <CanopyLogo size={24} />
          <p>Canopy · Original WebRTC learning project · Built with React, Socket.IO &amp; native WebRTC.</p>
        </div>
      </footer>
    </div>
  );
};
