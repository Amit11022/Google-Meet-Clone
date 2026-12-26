import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Video,
  Keyboard,
  ChevronLeft,
  ChevronRight,
  Link2,
  ShieldCheck,
  ScreenShare,
  MessageSquare,
  Paperclip,
  Disc,
  Users,
  Check,
  Copy,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { MeetingPointLogo } from '../components/MeetingPointLogo';
import { generateMeetingCode, normalizeMeetingCode } from '../utils/meeting';

interface LandingPageProps {
  onOpenAuth: (mode?: 'login' | 'signup' | 'guest') => void;
}

const SLIDES = [
  {
    id: 'link',
    title: 'Get a link you can share',
    description:
      'Click New meeting to get a link you can send to people you want to meet with.',
  },
  {
    id: 'present',
    title: 'Share screens & files live',
    description:
      'Present a tab or window smoothly and send files directly peer-to-peer over WebRTC.',
  },
  {
    id: 'safe',
    title: 'Your meeting is safe',
    description:
      'No one can join a meeting unless invited or admitted by the host. All media uses DTLS-SRTP.',
  },
];

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Encrypted peer-to-peer calls',
    description: 'Native WebRTC media streams directly between browsers with mandatory DTLS-SRTP.',
  },
  {
    icon: ScreenShare,
    title: 'Smooth screen sharing',
    description: 'Switch between camera and screen via replaceTrack with a focused presentation layout.',
  },
  {
    icon: Paperclip,
    title: 'Direct file transfer',
    description: 'Chunked RTCDataChannel transfers with backpressure, progress bars, and safety warnings.',
  },
  {
    icon: Users,
    title: 'Waiting room & host controls',
    description: 'Admit guests, request mute, and remove participants with server-enforced permissions.',
  },
  {
    icon: MessageSquare,
    title: 'In-meeting chat',
    description: 'Clean side-panel chat with timestamps, unread badges, and XSS-safe rendering.',
  },
  {
    icon: Disc,
    title: 'Host recording',
    description: 'Record locally to WebM with a visible recording indicator shown to everyone.',
  },
];

/**
 * Meeting Point Landing Page — inspired by Google Meet's clean, spacious
 * two-column layout: headline + "New meeting" pill + "Enter a code or link"
 * on the left, interactive 3-slide circular carousel on the right.
 */
export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuth }) => {
  const navigate = useNavigate();
  const [joinCode, setJoinCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [slideIndex, setSlideIndex] = useState(0);

  const handleNewMeeting = () => {
    const code = generateMeetingCode();
    navigate(`/lobby/${code}`, { state: { isCreator: true } });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeMeetingCode(joinCode);
    if (!code || code.length < 3) {
      setCodeError('Enter a valid meeting code or invite link.');
      return;
    }
    setCodeError('');
    navigate(`/lobby/${code}`);
  };

  const prevSlide = () => setSlideIndex((i) => (i - 1 + SLIDES.length) % SLIDES.length);
  const nextSlide = () => setSlideIndex((i) => (i + 1) % SLIDES.length);
  const activeSlide = SLIDES[slideIndex];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar onOpenAuth={onOpenAuth} />

      <main className="flex-1">
        {/* Google Meet-inspired spacious two-column hero */}
        <section className="max-w-[1280px] mx-auto px-6 sm:px-10 pt-10 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            {/* Left column */}
            <div className="lg:col-span-6 animate-fade-in">
              <h1 className="text-[36px] sm:text-[44px] font-normal leading-[1.18] tracking-[-0.02em]">
                Video calls and meetings for everyone
              </h1>
              <p
                className="mt-4 text-[17px] sm:text-[18px] leading-[1.5] max-w-lg font-normal"
                style={{ color: 'var(--text-muted)' }}
              >
                Connect, collaborate, and share from anywhere with{' '}
                <span className="font-medium" style={{ color: 'var(--text)' }}>
                  Meeting Point
                </span>{' '}
                — built with native WebRTC for up to 6 participants per room.
              </p>

              {/* Inline New meeting + Enter code or link + Join */}
              <div className="mt-10 flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={handleNewMeeting}
                  className="inline-flex items-center justify-center gap-2.5 h-12 px-6 rounded-full text-sm font-medium btn-primary cursor-pointer shrink-0"
                >
                  <Video className="w-[18px] h-[18px]" />
                  New meeting
                </button>

                <form
                  onSubmit={handleJoinSubmit}
                  className="flex items-center gap-2 flex-1 max-w-sm"
                  noValidate
                >
                  <div className="relative flex-1">
                    <Keyboard
                      className="w-[18px] h-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--text-muted)' }}
                    />
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => {
                        setJoinCode(e.target.value);
                        if (codeError) setCodeError('');
                      }}
                      placeholder="Enter a code or link"
                      aria-label="Enter a code or link"
                      className="w-full h-12 rounded-md pl-11 pr-3 text-[15px] input-field"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!joinCode.trim()}
                    className="h-12 px-3 rounded-md text-sm font-medium transition cursor-pointer disabled:cursor-default"
                    style={{
                      color: joinCode.trim() ? 'var(--accent)' : 'var(--text-subtle)',
                      opacity: joinCode.trim() ? 1 : 0.65,
                    }}
                  >
                    Join
                  </button>
                </form>
              </div>

              {codeError && (
                <p role="alert" className="mt-2 text-xs font-medium" style={{ color: 'var(--danger)' }}>
                  {codeError}
                </p>
              )}

              <div className="mt-10 pt-6 border-t" style={{ borderColor: 'var(--border)' }}>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  No account required to join —{' '}
                  <button
                    type="button"
                    onClick={() => onOpenAuth('guest')}
                    className="font-medium hover:underline cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    continue as a guest
                  </button>{' '}
                  or browse{' '}
                  <a
                    href="#features"
                    className="font-medium hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    all features
                  </a>
                  .
                </p>
              </div>
            </div>

            {/* Right column: Interactive circular carousel (like Google Meet's onboarding carousel) */}
            <div className="lg:col-span-6 flex flex-col items-center">
              <div className="flex items-center justify-center gap-3 sm:gap-6 w-full max-w-[460px]">
                <button
                  type="button"
                  onClick={prevSlide}
                  aria-label="Previous slide"
                  className="w-10 h-10 rounded-full inline-flex items-center justify-center hover:bg-[var(--bg-subtle)] transition shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                {/* Circular graphic stage */}
                <div
                  className="w-[240px] h-[240px] sm:w-[290px] sm:h-[290px] rounded-full flex items-center justify-center relative shrink-0 transition-colors"
                  style={{ backgroundColor: 'var(--accent-soft)' }}
                >
                  {activeSlide.id === 'link' && (
                    <div
                      className="w-[82%] rounded-2xl p-4 surface-card animate-fade-in"
                      style={{ boxShadow: 'var(--shadow-md)' }}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium" style={{ color: 'var(--text)' }}>
                          Here’s your meeting link
                        </span>
                        <span
                          className="w-6 h-6 rounded-full inline-flex items-center justify-center"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Link2 className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[11px] font-mono-code"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                      >
                        <span className="truncate">kpm-qzrt-vbn</span>
                        <Copy className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                      </div>
                      <div className="mt-3 flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <Check className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
                        Ready to share with up to 6 people
                      </div>
                    </div>
                  )}

                  {activeSlide.id === 'present' && (
                    <div
                      className="w-[84%] rounded-2xl p-3.5 surface-card animate-fade-in"
                      style={{ boxShadow: 'var(--shadow-md)' }}
                    >
                      <div
                        className="aspect-[16/10] rounded-lg p-3 flex flex-col justify-between"
                        style={{ backgroundColor: 'var(--stage-bg)' }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-[#e8eaed] font-medium inline-flex items-center gap-1">
                            <ScreenShare className="w-3 h-3 text-[#8ab4f8]" />
                            Presenting tab
                          </span>
                          <span className="w-2 h-2 rounded-full bg-[#81c995]" />
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <div className="col-span-2 h-11 rounded bg-[#2d3d5c]" />
                          <div className="space-y-1.5">
                            <div className="h-5 rounded bg-[#3c4043]" />
                            <div className="h-4.5 rounded bg-[#3c4043]" />
                          </div>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <span className="inline-flex items-center gap-1">
                          <Paperclip className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                          slides.pdf
                        </span>
                        <span className="font-medium" style={{ color: 'var(--accent)' }}>100%</span>
                      </div>
                    </div>
                  )}

                  {activeSlide.id === 'safe' && (
                    <div
                      className="w-[74%] rounded-2xl p-5 surface-card text-center animate-fade-in"
                      style={{ boxShadow: 'var(--shadow-md)' }}
                    >
                      <div
                        className="w-14 h-14 mx-auto rounded-full flex items-center justify-center mb-3"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                      >
                        <ShieldCheck className="w-7 h-7" />
                      </div>
                      <p className="text-sm font-medium">Protected room</p>
                      <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Waiting room on · DTLS-SRTP encrypted
                      </p>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={nextSlide}
                  aria-label="Next slide"
                  className="w-10 h-10 rounded-full inline-flex items-center justify-center hover:bg-[var(--bg-subtle)] transition shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-6 text-center max-w-xs min-h-[78px]">
                <h2 className="text-[22px] font-normal">{activeSlide.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {activeSlide.description}
                </p>
              </div>

              {/* Pagination dots */}
              <div className="mt-3 flex items-center gap-2" role="tablist" aria-label="Feature slides">
                {SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === slideIndex}
                    aria-label={`Slide ${idx + 1}: ${s.title}`}
                    onClick={() => setSlideIndex(idx)}
                    className="w-2 h-2 rounded-full transition cursor-pointer"
                    style={{
                      backgroundColor: idx === slideIndex ? 'var(--accent)' : 'var(--border-strong)',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Clean feature grid below the fold */}
        <section
          id="features"
          className="border-t py-16"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <div className="max-w-[1200px] mx-auto px-6 sm:px-10">
            <h2 className="text-2xl font-normal mb-2">Built for clear, reliable calls</h2>
            <p className="text-sm mb-8" style={{ color: 'var(--text-muted)' }}>
              Powered by React, Express, Socket.IO, MongoDB, and native browser WebRTC APIs.
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <article key={title} className="rounded-2xl p-5 surface-card">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center mb-3.5"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-[15px] font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t py-6 px-6 sm:px-10" style={{ borderColor: 'var(--border)' }}>
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs" style={{ color: 'var(--text-subtle)' }}>
          <MeetingPointLogo size={24} />
          <p>Meeting Point · Native WebRTC video meetings · Open learning project</p>
        </div>
      </footer>
    </div>
  );
};
