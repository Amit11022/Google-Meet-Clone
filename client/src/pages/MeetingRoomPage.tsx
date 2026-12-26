import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  ScreenShare,
  Hand,
  MessageSquare,
  Users,
  Paperclip,
  PhoneOff,
  Copy,
  Check,
  LayoutGrid,
  Square,
  Disc,
  Send,
  X,
  Crown,
  Download,
} from 'lucide-react';
import { CanopyLogo } from '../components/CanopyLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import {
  MOCK_FILES,
  MOCK_MESSAGES,
  MOCK_PARTICIPANTS,
  type MockChatMessage,
} from '../data/mock';
import { formatDuration, getInitials } from '../utils/meeting';

type DrawerTab = 'chat' | 'people' | 'files' | null;
type LayoutMode = 'grid' | 'spotlight';

interface LobbyNavState {
  displayName?: string;
  isMicOn?: boolean;
  isCameraOn?: boolean;
  isHost?: boolean;
}

/**
 * Phase 2 Meeting Room Shell.
 * Visual stage is always calm dark charcoal-pine so video tiles have natural contrast,
 * while the side drawer adapts cleanly to the user's light/dark theme.
 * Mock peers/chat/files will be replaced by Socket.IO + WebRTC in Phases 3–10.
 */
export const MeetingRoomPage: React.FC = () => {
  const { code = 'oak-101-cove' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = (location.state as LobbyNavState | null) ?? {};

  const selfName = navState.displayName || 'You';
  const isHost = navState.isHost ?? true;

  const [isMicOn, setIsMicOn] = useState(navState.isMicOn ?? true);
  const [isCameraOn, setIsCameraOn] = useState(navState.isCameraOn ?? false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [layout, setLayout] = useState<LayoutMode>('grid');
  const [drawer, setDrawer] = useState<DrawerTab>(null);
  const [copied, setCopied] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [unreadCount, setUnreadCount] = useState(MOCK_MESSAGES.length);
  const [messages, setMessages] = useState<MockChatMessage[]>(MOCK_MESSAGES);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const toggleDrawer = (tab: Exclude<DrawerTab, null>) => {
    setDrawer((prev) => {
      const next = prev === tab ? null : tab;
      if (next === 'chat') setUnreadCount(0);
      return next;
    });
  };

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}/lobby/${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored on restricted clipboard origins
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setMessages((prev) => [
      ...prev,
      { id: `m-${Date.now()}`, sender: selfName, text, time, isSelf: true },
    ]);
    setDraft('');
  };

  const allParticipants = [
    {
      id: 'self',
      name: `${selfName} (You)`,
      isHost,
      isMicOn,
      isCameraOn,
      handRaised: isHandRaised,
      isSpeaking: false,
      avatarColor: '#176b53',
    },
    ...MOCK_PARTICIPANTS,
  ];

  const spotlightPeer = allParticipants.find((p) => p.isSpeaking) ?? allParticipants[0];
  const stripPeers = allParticipants.filter((p) => p.id !== spotlightPeer.id);

  return (
    <div
      className="h-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--stage-bg)', color: 'var(--stage-text)' }}
    >
      {/* Top bar */}
      <header
        className="h-14 px-3 sm:px-5 flex items-center justify-between gap-3 border-b shrink-0"
        style={{ borderColor: 'var(--stage-border)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <CanopyLogo size={26} onDark />
          <span className="hidden sm:inline-block h-4 w-px bg-[#2c3833]" />
          <button
            type="button"
            onClick={handleCopyInvite}
            title="Copy invite link"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono-code hover:bg-[#1f2c27] transition cursor-pointer truncate"
            style={{ color: 'var(--stage-muted)' }}
          >
            <span className="truncate">{code}</span>
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#42b894] shrink-0" />
            ) : (
              <Copy className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>
          <span className="hidden md:inline-block text-xs tabular-nums" style={{ color: 'var(--stage-muted)' }}>
            {formatDuration(elapsed)}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Placeholder slot for Phase 10 recording indicator */}
          <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#1a2621] text-[#9aa8a1] border border-[#2c3833]">
            <Disc className="w-3 h-3" />
            Not recording
          </span>

          <div className="inline-flex rounded-lg p-0.5 bg-[#1b2420] border border-[#2c3833]" role="group" aria-label="Layout">
            <button
              type="button"
              onClick={() => setLayout('grid')}
              aria-pressed={layout === 'grid'}
              aria-label="Grid layout"
              title="Grid layout"
              className="p-1.5 rounded-md cursor-pointer transition"
              style={{
                backgroundColor: layout === 'grid' ? '#2c3d36' : 'transparent',
                color: layout === 'grid' ? '#eef3f0' : '#9aa8a1',
              }}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('spotlight')}
              aria-pressed={layout === 'spotlight'}
              aria-label="Spotlight layout"
              title="Spotlight layout"
              className="p-1.5 rounded-md cursor-pointer transition"
              style={{
                backgroundColor: layout === 'spotlight' ? '#2c3d36' : 'transparent',
                color: layout === 'spotlight' ? '#eef3f0' : '#9aa8a1',
              }}
            >
              <Square className="w-4 h-4" />
            </button>
          </div>

          <ThemeToggle />
        </div>
      </header>

      {/* Main stage + optional side drawer */}
      <div className="flex-1 flex min-h-0">
        {/* Video stage */}
        <main className="flex-1 p-3 sm:p-5 flex flex-col min-w-0 min-h-0">
          {layout === 'grid' ? (
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 min-h-0 auto-rows-fr">
              {allParticipants.map((p) => (
                <ParticipantTile key={p.id} participant={p} />
              ))}
            </div>
          ) : (
            <div className="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">
              <div className="flex-1 min-h-0">
                <ParticipantTile participant={spotlightPeer} large />
              </div>
              <div className="flex lg:flex-col gap-2.5 lg:w-52 overflow-auto shrink-0">
                {stripPeers.map((p) => (
                  <div key={p.id} className="w-40 lg:w-full h-24 lg:h-32 shrink-0">
                    <ParticipantTile participant={p} compact />
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* Side drawer (Chat / People / Files) */}
        {drawer && (
          <aside
            aria-label={drawer === 'chat' ? 'Meeting chat' : drawer === 'people' ? 'Participants' : 'Shared files'}
            className="w-full sm:w-80 lg:w-[340px] border-l flex flex-col shrink-0 fixed inset-y-14 right-0 z-30 sm:static sm:inset-auto"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text)',
              borderColor: 'var(--border)',
            }}
          >
            <div
              className="h-12 px-4 flex items-center justify-between border-b shrink-0"
              style={{ borderColor: 'var(--border)' }}
            >
              <h2 className="text-sm font-bold capitalize">
                {drawer === 'people' ? `Participants (${allParticipants.length})` : drawer}
              </h2>
              <button
                type="button"
                onClick={() => setDrawer(null)}
                aria-label="Close panel"
                className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:bg-[var(--bg-subtle)] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawer === 'chat' && (
              <>
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.isSelf ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] mb-1" style={{ color: 'var(--text-subtle)' }}>
                        <span className="font-medium">{msg.isSelf ? 'You' : msg.sender}</span>
                        <span>·</span>
                        <span>{msg.time}</span>
                      </div>
                      <p
                        className="px-3 py-2 rounded-2xl text-sm max-w-[88%] break-words"
                        style={{
                          backgroundColor: msg.isSelf ? 'var(--accent)' : 'var(--bg-subtle)',
                          color: msg.isSelf ? 'var(--accent-text)' : 'var(--text)',
                        }}
                      >
                        {msg.text}
                      </p>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={handleSendMessage}
                  className="p-3 border-t flex gap-2"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Send a message…"
                    aria-label="Chat message"
                    className="flex-1 rounded-xl px-3 py-2 text-sm input-field"
                  />
                  <button
                    type="submit"
                    aria-label="Send message"
                    disabled={!draft.trim()}
                    className="w-9 h-9 rounded-xl inline-flex items-center justify-center btn-primary cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}

            {drawer === 'people' && (
              <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {allParticipants.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-subtle)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                        style={{ backgroundColor: p.avatarColor }}
                      >
                        {getInitials(p.name.replace(' (You)', ''))}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate flex items-center gap-1.5">
                          <span className="truncate">{p.name}</span>
                          {p.isHost && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full font-semibold shrink-0"
                              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                            >
                              <Crown className="w-2.5 h-2.5" />
                              Host
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {p.handRaised && <Hand className="w-3.5 h-3.5 text-[#e2a24b]" />}
                      {p.isMicOn ? (
                        <Mic className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      ) : (
                        <MicOff className="w-3.5 h-3.5" style={{ color: 'var(--danger)' }} />
                      )}
                      {p.isCameraOn ? (
                        <Video className="w-3.5 h-3.5" />
                      ) : (
                        <VideoOff className="w-3.5 h-3.5 opacity-55" />
                      )}
                    </div>
                  </div>
                ))}
                <p className="px-3 pt-3 text-xs" style={{ color: 'var(--text-subtle)' }}>
                  Waiting room, mute requests, and remove controls wire up in Phase 7 (server-enforced).
                </p>
              </div>
            )}

            {drawer === 'files' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Files transfer directly over <span className="font-mono-code">RTCDataChannel</span> in Phase 9 (up to 25 MB, with a safety warning before opening).
                </p>
                {MOCK_FILES.map((file) => (
                  <div
                    key={file.id}
                    className="p-3 rounded-xl border flex items-center justify-between gap-2"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{file.name}</p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {file.sizeLabel} · {file.sender}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled
                      title="Available in Phase 9"
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center opacity-50"
                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom control dock */}
      <footer
        className="h-[74px] px-3 sm:px-6 border-t flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: 'var(--stage-border)' }}
      >
        <div className="hidden md:flex items-center gap-2 text-xs min-w-[140px]" style={{ color: 'var(--stage-muted)' }}>
          <span>UI Preview · Phase 2</span>
        </div>

        <div className="flex items-center justify-center gap-2 sm:gap-2.5 flex-1 md:flex-none">
          <ControlButton
            active={!isMicOn}
            danger={!isMicOn}
            label={isMicOn ? 'Mute microphone' : 'Unmute microphone'}
            onClick={() => setIsMicOn((v) => !v)}
          >
            {isMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          </ControlButton>

          <ControlButton
            active={!isCameraOn}
            danger={!isCameraOn}
            label={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
            onClick={() => setIsCameraOn((v) => !v)}
          >
            {isCameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </ControlButton>

          <ControlButton
            active={isSharing}
            label={isSharing ? 'Stop sharing screen' : 'Share screen (preview)'}
            onClick={() => setIsSharing((v) => !v)}
          >
            <ScreenShare className="w-5 h-5" />
          </ControlButton>

          <ControlButton
            active={isHandRaised}
            label={isHandRaised ? 'Lower hand' : 'Raise hand'}
            onClick={() => setIsHandRaised((v) => !v)}
          >
            <Hand className="w-5 h-5" />
          </ControlButton>

          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            aria-label="Leave meeting"
            className="h-11 px-4 sm:px-5 rounded-full inline-flex items-center gap-2 text-sm font-semibold text-white cursor-pointer transition hover:opacity-90"
            style={{ backgroundColor: '#b9382c' }}
          >
            <PhoneOff className="w-4 h-4" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>

        <div className="flex items-center justify-end gap-1.5 min-w-[120px] md:min-w-[140px]">
          <DrawerToggleButton
            active={drawer === 'chat'}
            label="Toggle chat panel"
            badge={unreadCount > 0 ? unreadCount : undefined}
            onClick={() => toggleDrawer('chat')}
          >
            <MessageSquare className="w-4 h-4" />
          </DrawerToggleButton>
          <DrawerToggleButton
            active={drawer === 'people'}
            label="Toggle participants panel"
            onClick={() => toggleDrawer('people')}
          >
            <Users className="w-4 h-4" />
          </DrawerToggleButton>
          <DrawerToggleButton
            active={drawer === 'files'}
            label="Toggle files panel"
            onClick={() => toggleDrawer('files')}
          >
            <Paperclip className="w-4 h-4" />
          </DrawerToggleButton>
        </div>
      </footer>
    </div>
  );
};

interface ParticipantTileProps {
  participant: {
    id: string;
    name: string;
    isHost: boolean;
    isMicOn: boolean;
    isCameraOn: boolean;
    isSpeaking?: boolean;
    handRaised?: boolean;
    avatarColor: string;
  };
  large?: boolean;
  compact?: boolean;
}

const ParticipantTile: React.FC<ParticipantTileProps> = ({ participant, large, compact }) => {
  return (
    <div
      className="relative w-full h-full rounded-2xl overflow-hidden flex items-center justify-center min-h-[120px]"
      style={{
        backgroundColor: 'var(--stage-surface)',
        boxShadow: participant.isSpeaking
          ? 'inset 0 0 0 2px #42b894'
          : 'inset 0 0 0 1px var(--stage-border)',
      }}
    >
      <div
        className={`rounded-full flex items-center justify-center font-display font-bold text-white ${
          large ? 'w-24 h-24 text-2xl' : compact ? 'w-10 h-10 text-xs' : 'w-16 h-16 sm:w-20 sm:h-20 text-lg sm:text-xl'
        }`}
        style={{ backgroundColor: participant.avatarColor }}
      >
        {getInitials(participant.name.replace(' (You)', ''))}
      </div>

      {participant.handRaised && (
        <span
          className="absolute top-2.5 right-2.5 px-2 py-1 rounded-full bg-[#e2a24b]/20 text-[#f3be72] text-[11px] font-medium inline-flex items-center gap-1"
          title="Hand raised"
        >
          <Hand className="w-3 h-3" />
          {!compact && 'Hand raised'}
        </span>
      )}

      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
        <span className="px-2.5 py-1 rounded-lg bg-black/50 backdrop-blur-xs text-xs text-[#f1f4f2] truncate">
          {participant.name}
        </span>
        <span className="w-6 h-6 rounded-full bg-black/50 flex items-center justify-center shrink-0">
          {participant.isMicOn ? (
            <Mic className="w-3.5 h-3.5 text-[#42b894]" />
          ) : (
            <MicOff className="w-3.5 h-3.5 text-[#e05d50]" />
          )}
        </span>
      </div>
    </div>
  );
};

const ControlButton: React.FC<{
  active?: boolean;
  danger?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ active, danger, label, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    aria-pressed={active}
    title={label}
    className="w-11 h-11 rounded-full inline-flex items-center justify-center transition cursor-pointer"
    style={{
      backgroundColor: danger ? '#b9382c' : active ? '#285947' : '#1f2b26',
      color: danger || active ? '#ffffff' : '#e4ece8',
      border: '1px solid rgba(255,255,255,0.1)',
    }}
  >
    {children}
  </button>
);

const DrawerToggleButton: React.FC<{
  active: boolean;
  label: string;
  badge?: number;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ active, label, badge, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    aria-pressed={active}
    title={label}
    className="relative w-10 h-10 rounded-full inline-flex items-center justify-center transition cursor-pointer"
    style={{
      backgroundColor: active ? '#42b894' : '#1b2420',
      color: active ? '#081712' : '#d8e3dd',
      border: '1px solid rgba(255,255,255,0.08)',
    }}
  >
    {children}
    {badge !== undefined && (
      <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#e2a24b] text-[#181207] text-[10px] font-bold inline-flex items-center justify-center">
        {badge}
      </span>
    )}
  </button>
);
