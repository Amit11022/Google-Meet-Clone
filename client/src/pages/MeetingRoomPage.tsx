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
  Info,
  Send,
  X,
  Crown,
  Download,
  Smile,
} from 'lucide-react';
import {
  MOCK_FILES,
  MOCK_MESSAGES,
  MOCK_PARTICIPANTS,
  type MockChatMessage,
} from '../data/mock';
import { formatClockTime, formatDuration, getInitials } from '../utils/meeting';

type DrawerTab = 'info' | 'people' | 'chat' | 'files' | null;
type LayoutMode = 'grid' | 'spotlight';

interface LobbyNavState {
  displayName?: string;
  isMicOn?: boolean;
  isCameraOn?: boolean;
  isHost?: boolean;
}

/**
 * Meeting Room — modeled directly after Google Meet's iconic layout:
 * - Full-bleed dark charcoal stage (#202124) with rounded-xl participant tiles
 * - Detached, floating rounded-2xl right side panel card (Info, People, Chat, Files)
 * - Clean 3-zone bottom bar: [Clock | code]  [circular controls + red pill leave]  [panel icons]
 */
export const MeetingRoomPage: React.FC = () => {
  const { code = 'kpm-qzrt-vbn' } = useParams<{ code: string }>();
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
  const [now, setNow] = useState(() => new Date());
  const [elapsed, setElapsed] = useState(0);
  const [unreadCount, setUnreadCount] = useState(MOCK_MESSAGES.length);
  const [messages, setMessages] = useState<MockChatMessage[]>(MOCK_MESSAGES);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsed((s) => s + 1);
      setNow(new Date());
    }, 1000);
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
      // Clipboard unavailable
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}`,
        sender: selfName,
        text,
        time: formatClockTime(new Date()),
        isSelf: true,
      },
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
      avatarColor: '#1d5fe6',
    },
    ...MOCK_PARTICIPANTS,
  ];

  const spotlightPeer = allParticipants.find((p) => p.isSpeaking) ?? allParticipants[0];
  const stripPeers = allParticipants.filter((p) => p.id !== spotlightPeer.id);
  const inviteUrl = `${window.location.origin}/lobby/${code}`;

  return (
    <div
      className="h-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: '#202124', color: '#e8eaed' }}
    >
      {/* Main stage + Google Meet detached floating side card */}
      <div className="flex-1 flex min-h-0 p-3 sm:p-4 gap-3 sm:gap-4">
        {/* Video grid / spotlight */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {layout === 'grid' ? (
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 min-h-0 auto-rows-fr">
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

        {/* Detached rounded side panel (exact Google Meet geometry) */}
        {drawer && (
          <aside
            aria-label={
              drawer === 'info'
                ? 'Meeting details'
                : drawer === 'people'
                ? 'People'
                : drawer === 'chat'
                ? 'In-call messages'
                : 'Shared files'
            }
            className="w-[calc(100%-24px)] sm:w-[340px] lg:w-[360px] rounded-2xl flex flex-col shrink-0 fixed inset-y-3 right-3 z-30 sm:static sm:inset-auto shadow-xl overflow-hidden"
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text)' }}
          >
            <div className="h-14 px-5 flex items-center justify-between shrink-0">
              <h2 className="text-[18px] font-normal">
                {drawer === 'info' && 'Meeting details'}
                {drawer === 'people' && 'People'}
                {drawer === 'chat' && 'In-call messages'}
                {drawer === 'files' && 'Shared files'}
              </h2>
              <button
                type="button"
                onClick={() => setDrawer(null)}
                aria-label="Close panel"
                className="w-9 h-9 rounded-full inline-flex items-center justify-center hover:bg-[var(--bg-subtle)] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {drawer === 'info' && (
              <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-4">
                <div>
                  <h3 className="text-sm font-medium mb-1">Joining info</h3>
                  <p className="text-xs break-all select-all" style={{ color: 'var(--text-muted)' }}>
                    {inviteUrl}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="mt-3 inline-flex items-center gap-2 text-sm font-medium px-3 py-1.5 rounded-full hover:bg-[var(--accent-soft)] transition cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'Link copied' : 'Copy joining info'}
                  </button>
                </div>
                <div className="pt-3 border-t text-xs space-y-1.5" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  <p>Elapsed time: {formatDuration(elapsed)}</p>
                  <p>Topology: Peer-to-peer WebRTC mesh (max 6)</p>
                  <p>Encryption: Mandatory DTLS-SRTP</p>
                </div>
              </div>
            )}

            {drawer === 'people' && (
              <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-1">
                <p className="px-2 pb-2 text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  In call ({allParticipants.length})
                </p>
                {allParticipants.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-2 py-2.5 rounded-xl hover:bg-[var(--bg-subtle)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                        style={{ backgroundColor: p.avatarColor }}
                      >
                        {getInitials(p.name.replace(' (You)', ''))}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{p.name}</p>
                        {p.isHost && (
                          <p className="text-[11px] inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                            <Crown className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                            Meeting host
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {p.handRaised && <Hand className="w-4 h-4 text-[#b06000]" />}
                      {p.isMicOn ? (
                        <Mic className="w-4 h-4" />
                      ) : (
                        <MicOff className="w-4 h-4" style={{ color: 'var(--danger)' }} />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {drawer === 'chat' && (
              <>
                <div className="mx-4 mb-2 px-3 py-2 rounded-lg text-[11px]" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                  Messages can only be seen by people in the call and are cleared when the call ends.
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-2 space-y-3.5">
                  {messages.map((msg) => (
                    <div key={msg.id}>
                      <div className="flex items-baseline gap-2 mb-0.5">
                        <span className="text-[13px] font-medium">
                          {msg.isSelf ? 'You' : msg.sender}
                        </span>
                        <span className="text-[11px]" style={{ color: 'var(--text-subtle)' }}>
                          {msg.time}
                        </span>
                      </div>
                      <p className="text-[13px] leading-relaxed break-words" style={{ color: 'var(--text)' }}>
                        {msg.text}
                      </p>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendMessage} className="p-3 shrink-0">
                  <div
                    className="flex items-center gap-2 rounded-full px-4 h-11"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Send a message"
                      aria-label="Send a message"
                      className="flex-1 bg-transparent text-sm focus:outline-none"
                      style={{ color: 'var(--text)' }}
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      disabled={!draft.trim()}
                      className="w-8 h-8 rounded-full inline-flex items-center justify-center transition cursor-pointer disabled:opacity-35"
                      style={{ color: draft.trim() ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </>
            )}

            {drawer === 'files' && (
              <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Direct peer-to-peer transfers over <span className="font-mono-code">RTCDataChannel</span> connect in Phase 9.
                </p>
                {MOCK_FILES.map((file) => (
                  <div
                    key={file.id}
                    className="p-3 rounded-xl flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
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
                      className="w-8 h-8 rounded-full inline-flex items-center justify-center opacity-50"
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

      {/* Iconic Google Meet 3-zone bottom control bar */}
      <footer className="h-[80px] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
        {/* Left: Live time | Meeting code */}
        <div className="hidden md:flex items-center gap-3 min-w-[200px] text-[15px] text-[#e8eaed]">
          <span className="tabular-nums font-medium">{formatClockTime(now)}</span>
          <span className="h-4 w-px bg-[#5f6368]" />
          <button
            type="button"
            onClick={handleCopyInvite}
            title="Copy meeting link"
            className="inline-flex items-center gap-1.5 font-mono-code text-sm hover:text-white transition cursor-pointer"
          >
            {code}
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#81c995]" />
            ) : (
              <Copy className="w-3.5 h-3.5 opacity-70" />
            )}
          </button>
        </div>

        {/* Center: Circular Meet controls + red pill Leave button */}
        <div className="flex items-center justify-center gap-2 sm:gap-3 flex-1 md:flex-none">
          <RoundControl
            active={!isMicOn}
            danger={!isMicOn}
            label={isMicOn ? 'Turn off microphone' : 'Turn on microphone'}
            onClick={() => setIsMicOn((v) => !v)}
          >
            {isMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          </RoundControl>

          <RoundControl
            active={!isCameraOn}
            danger={!isCameraOn}
            label={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
            onClick={() => setIsCameraOn((v) => !v)}
          >
            {isCameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </RoundControl>

          <RoundControl
            active={false}
            label="Send a reaction (Phase 8)"
            onClick={() => {}}
            className="hidden sm:inline-flex"
          >
            <Smile className="w-5 h-5" />
          </RoundControl>

          <RoundControl
            active={isSharing}
            label={isSharing ? 'Stop presenting' : 'Present now (Phase 5)'}
            onClick={() => setIsSharing((v) => !v)}
          >
            <ScreenShare className="w-5 h-5" />
          </RoundControl>

          <RoundControl
            active={isHandRaised}
            label={isHandRaised ? 'Lower hand' : 'Raise hand'}
            onClick={() => setIsHandRaised((v) => !v)}
          >
            <Hand className="w-5 h-5" />
          </RoundControl>

          <RoundControl
            active={layout === 'spotlight'}
            label={layout === 'grid' ? 'Switch to spotlight layout' : 'Switch to grid layout'}
            onClick={() => setLayout((l) => (l === 'grid' ? 'spotlight' : 'grid'))}
            className="hidden sm:inline-flex"
          >
            {layout === 'grid' ? <LayoutGrid className="w-5 h-5" /> : <Square className="w-5 h-5" />}
          </RoundControl>

          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            aria-label="Leave call"
            title="Leave call"
            className="h-11 px-5 rounded-full inline-flex items-center justify-center text-white cursor-pointer transition hover:brightness-110 ml-1"
            style={{ backgroundColor: '#ea4335' }}
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>

        {/* Right: Panel toggle icons */}
        <div className="flex items-center justify-end gap-1 min-w-[140px] md:min-w-[200px]">
          <SideIconButton
            active={drawer === 'info'}
            label="Meeting details"
            onClick={() => toggleDrawer('info')}
            className="hidden sm:inline-flex"
          >
            <Info className="w-5 h-5" />
          </SideIconButton>

          <SideIconButton
            active={drawer === 'people'}
            label="Show everyone"
            badge={allParticipants.length}
            onClick={() => toggleDrawer('people')}
          >
            <Users className="w-5 h-5" />
          </SideIconButton>

          <SideIconButton
            active={drawer === 'chat'}
            label="Chat with everyone"
            badge={unreadCount > 0 ? unreadCount : undefined}
            accentBadge={unreadCount > 0}
            onClick={() => toggleDrawer('chat')}
          >
            <MessageSquare className="w-5 h-5" />
          </SideIconButton>

          <SideIconButton
            active={drawer === 'files'}
            label="Shared files"
            onClick={() => toggleDrawer('files')}
          >
            <Paperclip className="w-5 h-5" />
          </SideIconButton>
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
      className="relative w-full h-full rounded-xl overflow-hidden flex items-center justify-center min-h-[120px]"
      style={{
        backgroundColor: '#3c4043',
        boxShadow: participant.isSpeaking ? 'inset 0 0 0 3px #8ab4f8' : 'none',
      }}
    >
      <div
        className={`rounded-full flex items-center justify-center font-medium text-white ${
          large ? 'w-28 h-28 text-3xl' : compact ? 'w-11 h-11 text-sm' : 'w-20 h-20 sm:w-24 sm:h-24 text-2xl'
        }`}
        style={{ backgroundColor: participant.avatarColor }}
      >
        {getInitials(participant.name.replace(' (You)', ''))}
      </div>

      {/* Top-right muted indicator like Google Meet */}
      {!participant.isMicOn && (
        <span
          className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#202124]/65 flex items-center justify-center"
          title="Microphone off"
        >
          <MicOff className="w-3.5 h-3.5 text-white" />
        </span>
      )}

      {participant.handRaised && participant.isMicOn && (
        <span
          className="absolute top-2.5 right-2.5 px-2 py-1 rounded-full bg-[#202124]/75 text-[#fdd663] text-xs inline-flex items-center gap-1"
          title="Hand raised"
        >
          <Hand className="w-3.5 h-3.5" />
        </span>
      )}

      {/* Bottom-left participant name */}
      <span className="absolute bottom-3 left-3.5 text-[13px] font-medium text-white drop-shadow-sm truncate max-w-[80%]">
        {participant.name}
      </span>
    </div>
  );
};

const RoundControl: React.FC<{
  active?: boolean;
  danger?: boolean;
  label: string;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}> = ({ active, danger, label, onClick, className = '', children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    aria-pressed={active}
    title={label}
    className={`w-11 h-11 rounded-full inline-flex items-center justify-center transition cursor-pointer hover:brightness-110 ${className}`}
    style={{
      backgroundColor: danger ? '#ea4335' : active ? '#8ab4f8' : '#3c4043',
      color: danger ? '#ffffff' : active ? '#202124' : '#e8eaed',
    }}
  >
    {children}
  </button>
);

const SideIconButton: React.FC<{
  active: boolean;
  label: string;
  badge?: number;
  accentBadge?: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}> = ({ active, label, badge, accentBadge, onClick, className = '', children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    aria-pressed={active}
    title={label}
    className={`relative w-11 h-11 rounded-full inline-flex items-center justify-center transition cursor-pointer hover:bg-[#3c4043]/60 ${className}`}
    style={{
      color: active ? '#8ab4f8' : '#e8eaed',
    }}
  >
    {children}
    {badge !== undefined && (
      <span
        className="absolute top-1.5 right-1 min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-semibold inline-flex items-center justify-center"
        style={{
          backgroundColor: accentBadge ? '#8ab4f8' : '#5f6368',
          color: accentBadge ? '#202124' : '#ffffff',
        }}
      >
        {badge}
      </span>
    )}
  </button>
);
