import React, { useEffect, useRef, useState } from 'react';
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
  Smile,
  Clock,
  AlertCircle,
  WifiOff,
  UserCheck,
  UserX,
} from 'lucide-react';
import type {
  ChatMessageDTO,
  IceServerConfig,
  ParticipantState,
  RecordingStateDTO,
  WaitingParticipant,
} from '@meeting-point/shared';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { createMeetingSocket, type MeetingSocket } from '../socket/socket';
import { acquireLocalMedia } from '../media/localMedia';
import { MeshMediaEngine } from '../media/MeshMediaEngine';
import { startScreenShare, type ScreenShareSession } from '../media/screenShare';
import type { MediaEngine, PeerConnectionStatus } from '../media/MediaEngine';
import { VideoTile } from '../components/VideoTile';
import { formatClockTime, formatDuration, getInitials } from '../utils/meeting';

type DrawerTab = 'info' | 'people' | 'chat' | 'files' | null;
type LayoutMode = 'grid' | 'spotlight';
type RoomPhase = 'connecting' | 'waiting' | 'joined' | 'denied' | 'removed' | 'error';

interface LobbyNavState {
  displayName?: string;
  isMicOn?: boolean;
  isCameraOn?: boolean;
}

const AVATAR_COLORS = ['#1d5fe6', '#137333', '#c26401', '#7627bb', '#007b83', '#b80672'];

function avatarColorFor(peerId: string): string {
  let hash = 0;
  for (let i = 0; i < peerId.length; i++) {
    hash = (hash * 31 + peerId.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

const DEFAULT_STUN_FALLBACK: IceServerConfig[] = [
  { urls: ['stun:stun.l.google.com:19302'] },
];

/**
 * Meeting Room — live Socket.IO signaling + native WebRTC mesh audio/video.
 * All peer connection details stay isolated behind the `MediaEngine` interface.
 */
export const MeetingRoomPage: React.FC = () => {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, token } = useAuth();
  const navState = (location.state as LobbyNavState | null) ?? {};

  const [roomPhase, setRoomPhase] = useState<RoomPhase>('connecting');
  const [statusMessage, setStatusMessage] = useState('Connecting to meeting…');
  const [socketConnected, setSocketConnected] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const [participants, setParticipants] = useState<ParticipantState[]>([]);
  const [waiting, setWaiting] = useState<WaitingParticipant[]>([]);
  const [hostId, setHostId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [recording, setRecording] = useState<RecordingStateDTO>({ isRecording: false });
  const [unreadCount, setUnreadCount] = useState(0);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerStatuses, setPeerStatuses] = useState<Record<string, PeerConnectionStatus>>({});

  const [isMicOn, setIsMicOn] = useState(navState.isMicOn ?? true);
  const [isCameraOn, setIsCameraOn] = useState(navState.isCameraOn ?? false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  const [layout, setLayout] = useState<LayoutMode>('grid');
  const [drawer, setDrawer] = useState<DrawerTab>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [elapsed, setElapsed] = useState(0);
  const [draft, setDraft] = useState('');

  const socketRef = useRef<MeetingSocket | null>(null);
  const engineRef = useRef<MediaEngine | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenSessionRef = useRef<ScreenShareSession | null>(null);
  const isCameraOnRef = useRef<boolean>(isCameraOn);
  isCameraOnRef.current = isCameraOn;
  const iceServersRef = useRef<IceServerConfig[]>(DEFAULT_STUN_FALLBACK);
  const drawerRef = useRef<DrawerTab>(drawer);
  drawerRef.current = drawer;

  const isHost = Boolean(user && hostId && user.id === hostId);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
      if (roomPhase === 'joined') setElapsed((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [roomPhase]);

  useEffect(() => {
    if (!code) {
      navigate('/');
      return;
    }
    if (!token || !user) {
      navigate(`/lobby/${code}`, { replace: true });
      return;
    }

    let cancelled = false;
    const socket = createMeetingSocket(token);
    const engine = new MeshMediaEngine(socket);
    socketRef.current = socket;
    engineRef.current = engine;

    const unsubRemoteStream = engine.on('remoteStream', (peerId, stream) => {
      // Spread into a new object so React updates video elements cleanly
      setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
    });

    const unsubRemoteRemoved = engine.on('remoteStreamRemoved', (peerId) => {
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
      setPeerStatuses((prev) => {
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
    });

    const unsubStatus = engine.on('connectionState', (peerId, status) => {
      setPeerStatuses((prev) => ({ ...prev, [peerId]: status }));
    });

    // Fetch ICE config from backend (.env-driven STUN/TURN) + acquire local media in parallel
    const prepareMediaAndIce = async () => {
      const [iceRes, mediaRes] = await Promise.all([
        api.getIceConfig(token).catch(() => null),
        acquireLocalMedia({
          wantAudio: navState.isMicOn ?? true,
          wantVideo: navState.isCameraOn ?? true,
        }),
      ]);

      if (cancelled) {
        mediaRes.stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      if (iceRes?.iceServers?.length) {
        iceServersRef.current = iceRes.iceServers;
      }

      localStreamRef.current = mediaRes.stream;
      setLocalStream(mediaRes.stream);
      engine.setLocalStream(mediaRes.stream);

      if (mediaRes.message) {
        setMediaNotice(mediaRes.message);
      }

      // Sync initial UI state to actual tracks acquired (e.g. audio-only fallback)
      const hasAudio = Boolean(mediaRes.stream?.getAudioTracks().length);
      const hasVideo = Boolean(mediaRes.stream?.getVideoTracks().length);
      const effectiveMic = hasAudio ? (navState.isMicOn ?? true) : false;
      const effectiveCam = hasVideo ? (navState.isCameraOn ?? true) : false;
      setIsMicOn(effectiveMic);
      setIsCameraOn(effectiveCam);

      engine.setAudioEnabled(effectiveMic);
      engine.setVideoEnabled(effectiveCam);

      return { effectiveMic, effectiveCam };
    };

    const mediaReadyPromise = prepareMediaAndIce();

    const emitJoin = async () => {
      const resolved = await mediaReadyPromise;
      if (cancelled) return;
      socket.emit(
        'room:join',
        {
          roomCode: code,
          isMicOn: resolved?.effectiveMic ?? false,
          isCameraOn: resolved?.effectiveCam ?? false,
        },
        (res) => {
          if (!res.ok) {
            setRoomPhase('error');
            setStatusMessage(res.error?.message || 'Unable to join this room.');
          }
        }
      );
    };

    socket.on('connect', () => {
      setSocketConnected(true);
      void emitJoin();
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('connect_error', (err) => {
      setSocketConnected(false);
      setRoomPhase('error');
      setStatusMessage(
        err.message === 'INVALID_TOKEN' || err.message === 'AUTH_REQUIRED'
          ? 'Your session expired. Please rejoin from the lobby.'
          : 'Cannot reach the Meeting Point server. Make sure the backend is running.'
      );
    });

    socket.on('room:waiting', (payload) => {
      setRoomPhase('waiting');
      setStatusMessage(payload.message);
    });

    socket.on('room:denied', (payload) => {
      setRoomPhase('denied');
      setStatusMessage(payload.reason);
    });

    socket.on('room:removed', (payload) => {
      engine.leave();
      setRoomPhase('removed');
      setStatusMessage(payload.reason);
    });

    socket.on('room:joined', (snapshot) => {
      setHostId(snapshot.hostId);
      setParticipants(snapshot.participants);
      setWaiting(snapshot.waiting);
      setMessages(snapshot.chatHistory);
      setRecording(snapshot.recording);
      setIsMicOn(snapshot.self.isMicOn);
      setIsCameraOn(snapshot.self.isCameraOn);
      setIsHandRaised(snapshot.self.isHandRaised);
      setRoomPhase('joined');

      // Start WebRTC mesh connections to every peer already in the room
      engine.join({
        roomCode: snapshot.roomCode,
        selfPeerId: user.id,
        iceServers: iceServersRef.current,
        existingPeerIds: snapshot.participants
          .map((p) => p.peerId)
          .filter((id) => id !== user.id),
      });
    });

    socket.on('peer:joined', ({ participant }) => {
      setParticipants((prev) => {
        const without = prev.filter((p) => p.peerId !== participant.peerId);
        return [...without, participant];
      });
      engine.addPeer(participant.peerId);
    });

    socket.on('peer:reconnected', ({ participant }) => {
      setParticipants((prev) =>
        prev.map((p) => (p.peerId === participant.peerId ? participant : p))
      );
      engine.restartIce(participant.peerId);
    });

    socket.on('peer:disconnected', ({ peerId }) => {
      setParticipants((prev) =>
        prev.map((p) => (p.peerId === peerId ? { ...p, connected: false } : p))
      );
    });

    socket.on('peer:left', ({ peerId }) => {
      setParticipants((prev) => prev.filter((p) => p.peerId !== peerId));
      engine.removePeer(peerId);
    });

    socket.on('peer:media-state', (state) => {
      setParticipants((prev) =>
        prev.map((p) =>
          p.peerId === state.peerId
            ? {
                ...p,
                isMicOn: state.isMicOn,
                isCameraOn: state.isCameraOn,
                isSharingScreen: state.isSharingScreen,
                isHandRaised: state.isHandRaised,
              }
            : p
        )
      );
    });

    socket.on('waiting:updated', ({ waiting: nextWaiting }) => {
      setWaiting(nextWaiting);
    });

    socket.on('chat:message', (msg) => {
      setMessages((prev) => [...prev, msg]);
      if (drawerRef.current !== 'chat' && msg.senderId !== user.id) {
        setUnreadCount((c) => c + 1);
      }
    });

    socket.on('recording:updated', (next) => {
      setRecording(next);
    });

    socket.connect();

    return () => {
      cancelled = true;
      unsubRemoteStream();
      unsubRemoteRemoved();
      unsubStatus();
      engine.leave();
      screenSessionRef.current?.stop();
      screenSessionRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      if (socket.connected) {
        socket.emit('room:leave', { roomCode: code });
      }
      socket.disconnect();
      socketRef.current = null;
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, token, user?.id]);

  const toggleMic = () => {
    const hasAudio = Boolean(localStreamRef.current?.getAudioTracks().length);
    if (!hasAudio) {
      setMediaNotice('No microphone available. Check your browser permissions or audio device.');
      return;
    }
    const next = !isMicOn;
    setIsMicOn(next);
    engineRef.current?.setAudioEnabled(next);
    socketRef.current?.emit('peer:media-state', { roomCode: code, isMicOn: next });
  };

  const toggleCamera = () => {
    const hasVideo = Boolean(localStreamRef.current?.getVideoTracks().length);
    if (!hasVideo) {
      setMediaNotice('No camera available. You can still speak and share your screen.');
      return;
    }
    const next = !isCameraOn;
    setIsCameraOn(next);
    // Only toggle the underlying camera track when not actively presenting
    if (!screenSessionRef.current) {
      engineRef.current?.setVideoEnabled(next);
    } else {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
    }
    socketRef.current?.emit('peer:media-state', { roomCode: code, isCameraOn: next });
  };

  const toggleHand = () => {
    const next = !isHandRaised;
    setIsHandRaised(next);
    socketRef.current?.emit('peer:media-state', { roomCode: code, isHandRaised: next });
  };

  const stopScreenShare = async () => {
    const session = screenSessionRef.current;
    if (!session) return;
    screenSessionRef.current = null;
    session.stop();
    setScreenStream(null);
    setIsSharing(false);

    // Restore camera track (or null if user had no camera) via replaceTrack
    const cameraTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
    if (cameraTrack) {
      cameraTrack.enabled = isCameraOnRef.current;
    }
    await engineRef.current?.replaceVideoTrack(cameraTrack);

    // Also update local state & broadcast to room immediately
    setParticipants((prev) =>
      prev.map((p) => (p.peerId === user?.id ? { ...p, isSharingScreen: false } : p))
    );
    socketRef.current?.emit('peer:media-state', { roomCode: code, isSharingScreen: false });
  };

  const toggleSharing = async () => {
    if (screenSessionRef.current) {
      await stopScreenShare();
      return;
    }

    try {
      const session = await startScreenShare();
      if (!session) return; // User canceled picker dialog

      screenSessionRef.current = session;
      setScreenStream(session.stream);
      setIsSharing(true);

      // Automatically return to camera when user clicks the browser's "Stop sharing" bar
      session.videoTrack.addEventListener('ended', () => {
        void stopScreenShare();
      });

      await engineRef.current?.replaceVideoTrack(session.videoTrack);

      setParticipants((prev) =>
        prev.map((p) => (p.peerId === user?.id ? { ...p, isSharingScreen: true } : p))
      );
      socketRef.current?.emit('peer:media-state', { roomCode: code, isSharingScreen: true });
    } catch (err) {
      setMediaNotice(err instanceof Error ? err.message : 'Unable to start screen sharing.');
    }
  };

  const toggleDrawer = (tab: Exclude<DrawerTab, null>) => {
    setDrawer((prev) => {
      const next = prev === tab ? null : tab;
      if (next === 'chat') setUnreadCount(0);
      return next;
    });
  };

  const handleLeave = () => {
    screenSessionRef.current?.stop();
    screenSessionRef.current = null;
    engineRef.current?.leave();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    socketRef.current?.emit('room:leave', { roomCode: code });
    socketRef.current?.disconnect();
    navigate('/dashboard');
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
    if (!text || !socketRef.current) return;
    socketRef.current.emit('chat:send', { roomCode: code, text }, (res) => {
      if (res.ok) setDraft('');
    });
  };

  const admitPeer = (targetPeerId: string) => {
    socketRef.current?.emit('host:admit', { roomCode: code, targetPeerId });
  };

  const denyPeer = (targetPeerId: string) => {
    socketRef.current?.emit('host:deny', { roomCode: code, targetPeerId });
  };

  const inviteUrl = `${window.location.origin}/lobby/${code}`;
  const gridCols =
    participants.length <= 1
      ? 'grid-cols-1 max-w-4xl mx-auto w-full'
      : participants.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : participants.length <= 4
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  const presenter = participants.find((p) => p.isSharingScreen) ?? null;
  const effectiveLayout: LayoutMode = presenter ? 'spotlight' : layout;
  const spotlightPeer = presenter ?? participants[0];
  const stripPeers = participants.filter((p) => p.peerId !== spotlightPeer?.peerId);

  if (roomPhase !== 'joined') {
    return (
      <div
        className="h-screen flex items-center justify-center p-6"
        style={{ backgroundColor: '#202124', color: '#e8eaed' }}
      >
        <div className="max-w-md w-full rounded-3xl p-8 text-center bg-[#292b2e] border border-[#3c4043] space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#3c4043] flex items-center justify-center">
            {roomPhase === 'waiting' || roomPhase === 'connecting' ? (
              <Clock className="w-7 h-7 text-[#8ab4f8]" />
            ) : (
              <AlertCircle className="w-7 h-7 text-[#f28b82]" />
            )}
          </div>
          <h1 className="text-2xl font-normal">
            {roomPhase === 'connecting' && 'Joining meeting…'}
            {roomPhase === 'waiting' && 'Asking to be let in…'}
            {roomPhase === 'denied' && 'You can’t join this call'}
            {roomPhase === 'removed' && 'Removed from meeting'}
            {roomPhase === 'error' && 'Unable to join'}
          </h1>
          <p className="text-sm text-[#9aa0a6]">{statusMessage}</p>
          <p className="font-mono-code text-xs text-[#80868b]">{code}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-2 h-11 px-6 rounded-full text-sm font-medium bg-[#8ab4f8] text-[#202124] cursor-pointer hover:brightness-105"
          >
            Return home
          </button>
        </div>
      </div>
    );
  }

  const streamFor = (peerId: string) => {
    if (peerId === user?.id) {
      return isSharing && screenStream ? screenStream : localStream;
    }
    return remoteStreams[peerId] ?? null;
  };

  return (
    <div
      className="h-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: '#202124', color: '#e8eaed' }}
    >
      {!socketConnected && (
        <div className="px-4 py-1.5 text-xs bg-[#3a3015] text-[#fdd663] flex items-center justify-center gap-2 shrink-0">
          <WifiOff className="w-3.5 h-3.5" />
          Connection lost — attempting to reconnect…
        </div>
      )}

      {mediaNotice && (
        <div className="px-4 py-1.5 text-xs bg-[#2c2f33] text-[#e8eaed] flex items-center justify-center gap-2 shrink-0">
          <AlertCircle className="w-3.5 h-3.5 text-[#fdd663]" />
          <span>{mediaNotice}</span>
          <button
            type="button"
            onClick={() => setMediaNotice(null)}
            aria-label="Dismiss notice"
            className="ml-2 p-0.5 rounded hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {recording.isRecording && (
        <div className="px-4 py-1.5 text-xs bg-[#3c1e1c] text-[#f6aea9] flex items-center justify-center gap-2 shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#ea4335] animate-pulse" />
          {recording.startedByName || 'Host'} is recording this meeting
        </div>
      )}

      {presenter && (
        <div className="px-4 py-1.5 text-xs bg-[#1f3354] text-[#d2e3fc] flex items-center justify-center gap-3 shrink-0">
          <ScreenShare className="w-3.5 h-3.5 text-[#8ab4f8]" />
          <span>
            {presenter.peerId === user?.id
              ? 'You are presenting your screen'
              : `${presenter.name} is presenting`}
          </span>
          {presenter.peerId === user?.id && (
            <button
              type="button"
              onClick={() => void stopScreenShare()}
              className="px-2.5 py-0.5 rounded-full bg-[#8ab4f8] text-[#062e6f] font-medium hover:brightness-105 cursor-pointer"
            >
              Stop presenting
            </button>
          )}
        </div>
      )}

      <div className="flex-1 flex min-h-0 p-3 sm:p-4 gap-3 sm:gap-4">
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {effectiveLayout === 'grid' || participants.length <= 1 ? (
            <div className={`flex-1 grid ${gridCols} gap-3 min-h-0 auto-rows-fr`}>
              {participants.map((p) => (
                <VideoTile
                  key={p.peerId}
                  participant={p}
                  stream={streamFor(p.peerId)}
                  isSelf={p.peerId === user?.id}
                  avatarColor={avatarColorFor(p.peerId)}
                  connectionStatus={peerStatuses[p.peerId]}
                  onRetryConnection={() => engineRef.current?.restartIce(p.peerId)}
                  mirror={p.peerId === user?.id && !isSharing}
                />
              ))}
            </div>
          ) : (
            <div className="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">
              <div className="flex-1 min-h-0">
                <VideoTile
                  participant={spotlightPeer}
                  stream={streamFor(spotlightPeer.peerId)}
                  isSelf={spotlightPeer.peerId === user?.id}
                  avatarColor={avatarColorFor(spotlightPeer.peerId)}
                  connectionStatus={peerStatuses[spotlightPeer.peerId]}
                  onRetryConnection={() => engineRef.current?.restartIce(spotlightPeer.peerId)}
                  mirror={spotlightPeer.peerId === user?.id && !isSharing}
                  large
                />
              </div>
              {stripPeers.length > 0 && (
                <div className="flex lg:flex-col gap-2.5 lg:w-52 overflow-auto shrink-0">
                  {stripPeers.map((p) => (
                    <div key={p.peerId} className="w-40 lg:w-full h-24 lg:h-32 shrink-0">
                      <VideoTile
                        participant={p}
                        stream={streamFor(p.peerId)}
                        isSelf={p.peerId === user?.id}
                        avatarColor={avatarColorFor(p.peerId)}
                        connectionStatus={peerStatuses[p.peerId]}
                        onRetryConnection={() => engineRef.current?.restartIce(p.peerId)}
                        mirror={p.peerId === user?.id && !isSharing}
                        compact
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>

        {drawer && (
          <aside
            aria-label={drawer}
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
                  <p>Topology: WebRTC P2P Mesh (perfect negotiation)</p>
                  <p>ICE servers configured: {iceServersRef.current.length}</p>
                </div>
              </div>
            )}

            {drawer === 'people' && (
              <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">
                {isHost && waiting.length > 0 && (
                  <div className="rounded-xl p-3 space-y-2" style={{ backgroundColor: 'var(--accent-soft)' }}>
                    <p className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                      Waiting to join ({waiting.length})
                    </p>
                    {waiting.map((w) => (
                      <div key={w.peerId} className="flex items-center justify-between gap-2 text-sm">
                        <span className="truncate font-medium">{w.name}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => denyPeer(w.peerId)}
                            title="Deny"
                            className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer"
                            style={{ color: 'var(--danger)' }}
                          >
                            <UserX className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => admitPeer(w.peerId)}
                            title="Admit"
                            className="px-2.5 py-1 rounded-full text-xs font-medium btn-primary cursor-pointer inline-flex items-center gap-1"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Admit
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1">
                  <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    In call ({participants.length})
                  </p>
                  {participants.map((p) => (
                    <div
                      key={p.peerId}
                      className="flex items-center justify-between gap-2 px-2 py-2.5 rounded-xl hover:bg-[var(--bg-subtle)]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                          style={{ backgroundColor: avatarColorFor(p.peerId) }}
                        >
                          {getInitials(p.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {p.name}
                            {p.peerId === user?.id ? ' (You)' : ''}
                          </p>
                          <p className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                            {p.isHost && (
                              <span className="inline-flex items-center gap-0.5">
                                <Crown className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                                Host
                              </span>
                            )}
                            {p.peerId !== user?.id && peerStatuses[p.peerId] && (
                              <span>· {peerStatuses[p.peerId]}</span>
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {p.isHandRaised && <Hand className="w-4 h-4 text-[#b06000]" />}
                        {p.isMicOn ? (
                          <Mic className="w-4 h-4" />
                        ) : (
                          <MicOff className="w-4 h-4" style={{ color: 'var(--danger)' }} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {drawer === 'chat' && (
              <>
                <div className="mx-4 mb-2 px-3 py-2 rounded-lg text-[11px]" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                  Messages are visible to everyone currently in the call.
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-2 space-y-3.5">
                  {messages.length === 0 ? (
                    <p className="text-xs text-center pt-8" style={{ color: 'var(--text-subtle)' }}>
                      No messages yet. Say hello!
                    </p>
                  ) : (
                    messages.map((msg) => (
                      <div key={msg.id}>
                        <div className="flex items-baseline gap-2 mb-0.5">
                          <span className="text-[13px] font-medium">
                            {msg.senderId === user?.id ? 'You' : msg.senderName}
                          </span>
                          <span className="text-[11px]" style={{ color: 'var(--text-subtle)' }}>
                            {formatClockTime(new Date(msg.sentAt))}
                          </span>
                        </div>
                        <p className="text-[13px] leading-relaxed break-words" style={{ color: 'var(--text)' }}>
                          {msg.text}
                        </p>
                      </div>
                    ))
                  )}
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
                  Direct peer-to-peer file sharing over <span className="font-mono-code">RTCDataChannel</span> connects in Phase 9.
                </p>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Google Meet 3-zone bottom bar */}
      <footer className="h-[80px] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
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

        <div className="flex items-center justify-center gap-2 sm:gap-3 flex-1 md:flex-none">
          <RoundControl
            active={!isMicOn}
            danger={!isMicOn}
            label={isMicOn ? 'Turn off microphone' : 'Turn on microphone'}
            onClick={toggleMic}
          >
            {isMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          </RoundControl>

          <RoundControl
            active={!isCameraOn}
            danger={!isCameraOn}
            label={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
            onClick={toggleCamera}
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
            label={isSharing ? 'Stop presenting' : 'Present now'}
            onClick={() => void toggleSharing()}
          >
            <ScreenShare className="w-5 h-5" />
          </RoundControl>

          <RoundControl
            active={isHandRaised}
            label={isHandRaised ? 'Lower hand' : 'Raise hand'}
            onClick={toggleHand}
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
            onClick={handleLeave}
            aria-label="Leave call"
            title="Leave call"
            className="h-11 px-5 rounded-full inline-flex items-center justify-center text-white cursor-pointer transition hover:brightness-110 ml-1"
            style={{ backgroundColor: '#ea4335' }}
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>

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
            badge={participants.length + (isHost ? waiting.length : 0)}
            accentBadge={isHost && waiting.length > 0}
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
