import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  CameraOff,
  Volume2,
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { CanopyLogo } from '../components/CanopyLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/meeting';

type DeviceStatus = 'loading' | 'ready' | 'denied' | 'missing';

/**
 * Pre-join lobby: lets users preview their camera, toggle mic/camera,
 * choose input/output devices, inspect a live mic level indicator,
 * and handle denied-permission or missing-device states gracefully.
 */
export const LobbyPage: React.FC = () => {
  const { code = 'oak-101-cove' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, joinAsGuest } = useAuth();
  const navState = (location.state as { isCreator?: boolean; waitingRoom?: boolean } | null) ?? {};

  const [displayName, setDisplayName] = useState(user?.name ?? '');
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(true);
  const [waitingRoom, setWaitingRoom] = useState(navState.waitingRoom ?? true);
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus>('loading');
  const [statusMessage, setStatusMessage] = useState('');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideo, setSelectedVideo] = useState('');
  const [selectedAudio, setSelectedAudio] = useState('');
  const [selectedOutput, setSelectedOutput] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const stopStream = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  // Acquire local preview stream whenever selected device changes
  useEffect(() => {
    let cancelled = false;

    async function startPreview() {
      stopStream();
      setDeviceStatus('loading');
      setStatusMessage('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setDeviceStatus('missing');
        setStatusMessage(
          'Your browser does not expose camera/mic APIs here. Use HTTPS or localhost.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: selectedVideo ? { deviceId: { exact: selectedVideo } } : true,
          audio: selectedAudio ? { deviceId: { exact: selectedAudio } } : true,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }

        // Apply initial toggle states to acquired tracks
        stream.getAudioTracks().forEach((t) => (t.enabled = isMicOn));
        stream.getVideoTracks().forEach((t) => (t.enabled = isCameraOn));

        // Enumerate devices after permission grant so labels are populated
        const devices = await navigator.mediaDevices.enumerateDevices();
        setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
        setAudioDevices(devices.filter((d) => d.kind === 'audioinput'));
        setOutputDevices(devices.filter((d) => d.kind === 'audiooutput'));
        setDeviceStatus('ready');

        // Lightweight microphone level meter using Web Audio AnalyserNode
        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          const source = ctx.createMediaStreamSource(new MediaStream([audioTrack]));
          source.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            analyser.getByteFrequencyData(bins);
            const avg = bins.reduce((sum, v) => sum + v, 0) / bins.length;
            setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
            rafRef.current = requestAnimationFrame(tick);
          };
          tick();
        }
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setDeviceStatus('denied');
          setStatusMessage(
            'Camera or microphone permission was blocked. Allow access in your browser settings, or join without media.'
          );
        } else {
          setDeviceStatus('missing');
          setStatusMessage(
            'No camera or microphone was detected. You can still join the meeting to listen and chat.'
          );
        }
      }
    }

    startPreview();
    return () => {
      cancelled = true;
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVideo, selectedAudio]);

  // Keep track enabled state synced with UI buttons
  useEffect(() => {
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = isMicOn));
  }, [isMicOn]);

  useEffect(() => {
    streamRef.current?.getVideoTracks().forEach((t) => (t.enabled = isCameraOn));
  }, [isCameraOn]);

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = displayName.trim() || user?.name || 'Guest';
    if (!user) {
      joinAsGuest(finalName);
    }
    stopStream();
    navigate(`/room/${code}`, {
      state: {
        displayName: finalName,
        isMicOn: deviceStatus === 'ready' ? isMicOn : false,
        isCameraOn: deviceStatus === 'ready' ? isCameraOn : false,
        isHost: navState.isCreator ?? true,
        waitingRoom,
      },
    });
  };

  const showVideo = deviceStatus === 'ready' && isCameraOn;

  return (
    <div className="min-h-screen flex flex-col">
      <header
        className="h-16 px-4 sm:px-6 flex items-center justify-between border-b"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-glass)' }}
      >
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back</span>
          </Link>
          <span className="h-5 w-px" style={{ backgroundColor: 'var(--border)' }} />
          <CanopyLogo size={26} />
        </div>
        <div className="flex items-center gap-2.5">
          <span
            className="hidden sm:inline-block font-mono-code text-xs px-2.5 py-1 rounded-full"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
          >
            {code}
          </span>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 lg:py-12 grid lg:grid-cols-12 gap-8 items-center">
        {/* Left: Live camera preview */}
        <div className="lg:col-span-7 space-y-4">
          <div
            className="relative aspect-video rounded-2xl overflow-hidden border flex items-center justify-center"
            style={{
              backgroundColor: 'var(--stage-bg)',
              borderColor: 'var(--stage-border)',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover -scale-x-100 ${showVideo ? 'block' : 'hidden'}`}
            />

            {!showVideo && (
              <div className="text-center px-6 py-8 text-[#d8e1dc]">
                {deviceStatus === 'loading' ? (
                  <p className="text-sm text-[#9aa8a1]">Checking camera &amp; microphone…</p>
                ) : (
                  <>
                    <div className="w-20 h-20 mx-auto rounded-full bg-[#1f332c] flex items-center justify-center text-xl font-display font-bold text-[#e8f0ec]">
                      {displayName.trim() ? getInitials(displayName) : <CameraOff className="w-7 h-7" />}
                    </div>
                    <p className="mt-4 text-sm font-medium">
                      {deviceStatus === 'ready' && !isCameraOn
                        ? 'Camera is turned off'
                        : deviceStatus === 'denied'
                        ? 'Media permission blocked'
                        : 'No camera detected'}
                    </p>
                    {statusMessage && (
                      <p className="mt-1.5 text-xs max-w-sm mx-auto text-[#9aa8a1]">
                        {statusMessage}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Top-left audio level indicator */}
            {deviceStatus === 'ready' && isMicOn && (
              <div
                className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-xs text-white text-[11px]"
                aria-label={`Microphone level ${audioLevel}%`}
              >
                <span className="flex items-end gap-0.5 h-3">
                  {[20, 45, 70].map((threshold, i) => (
                    <span
                      key={i}
                      className="w-0.5 rounded-full transition-all duration-75"
                      style={{
                        height: `${6 + i * 3}px`,
                        backgroundColor: audioLevel >= threshold ? '#42b894' : 'rgba(255,255,255,0.3)',
                      }}
                    />
                  ))}
                </span>
                Mic live
              </div>
            )}

            {/* Bottom floating toggle buttons */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsMicOn((v) => !v)}
                aria-pressed={!isMicOn}
                aria-label={isMicOn ? 'Mute microphone' : 'Unmute microphone'}
                className="w-12 h-12 rounded-full flex items-center justify-center transition cursor-pointer"
                style={{
                  backgroundColor: isMicOn ? 'rgba(20, 29, 25, 0.8)' : '#b9382c',
                  color: '#ffffff',
                  border: '1px solid rgba(255,255,255,0.18)',
                }}
              >
                {isMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={() => setIsCameraOn((v) => !v)}
                aria-pressed={!isCameraOn}
                aria-label={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
                className="w-12 h-12 rounded-full flex items-center justify-center transition cursor-pointer"
                style={{
                  backgroundColor: isCameraOn ? 'rgba(20, 29, 25, 0.8)' : '#b9382c',
                  color: '#ffffff',
                  border: '1px solid rgba(255,255,255,0.18)',
                }}
              >
                {isCameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Device selectors */}
          <div className="grid sm:grid-cols-3 gap-2.5">
            <label className="block">
              <span className="sr-only">Microphone</span>
              <select
                value={selectedAudio}
                onChange={(e) => setSelectedAudio(e.target.value)}
                disabled={audioDevices.length === 0}
                className="w-full rounded-xl px-3 py-2 text-xs input-field truncate"
              >
                {audioDevices.length === 0 ? (
                  <option value="">Default microphone</option>
                ) : (
                  audioDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Microphone ${i + 1}`}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="block">
              <span className="sr-only">Camera</span>
              <select
                value={selectedVideo}
                onChange={(e) => setSelectedVideo(e.target.value)}
                disabled={videoDevices.length === 0}
                className="w-full rounded-xl px-3 py-2 text-xs input-field truncate"
              >
                {videoDevices.length === 0 ? (
                  <option value="">Default camera</option>
                ) : (
                  videoDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="block relative">
              <span className="sr-only">Speaker</span>
              <Volume2
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-subtle)' }}
              />
              <select
                value={selectedOutput}
                onChange={(e) => setSelectedOutput(e.target.value)}
                disabled={outputDevices.length === 0}
                className="w-full rounded-xl pl-8 pr-3 py-2 text-xs input-field truncate"
              >
                {outputDevices.length === 0 ? (
                  <option value="">Default speakers</option>
                ) : (
                  outputDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Speaker ${i + 1}`}
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>
        </div>

        {/* Right: Join panel */}
        <form
          onSubmit={handleJoinRoom}
          className="lg:col-span-5 rounded-2xl p-6 sm:p-7 surface-card space-y-5"
        >
          <div>
            <h1 className="text-2xl font-bold">Ready to join?</h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
              Room <span className="font-mono-code font-medium">{code}</span>
            </p>
          </div>

          <div>
            <label htmlFor="lobby-name" className="block text-sm font-medium mb-1.5">
              Your display name
            </label>
            <input
              id="lobby-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter your name"
              required
              className="w-full rounded-xl px-3.5 py-2.5 text-sm input-field"
            />
          </div>

          {(navState.isCreator ?? true) && (
            <label className="flex items-start gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={waitingRoom}
                onChange={(e) => setWaitingRoom(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#14634d]"
              />
              <span>
                <span className="font-medium block">Waiting room enabled</span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Guests ask before entering so you stay in control.
                </span>
              </span>
            </label>
          )}

          {(deviceStatus === 'denied' || deviceStatus === 'missing') && (
            <div
              className="flex items-start gap-2 p-3 rounded-xl text-xs"
              style={{ backgroundColor: 'var(--amber-soft)', color: 'var(--amber)' }}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Joining without camera/mic is supported — you can still listen and chat.</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-xl text-sm font-semibold btn-primary cursor-pointer"
          >
            Join meeting
          </button>

          <p className="flex items-center justify-center gap-1.5 text-xs" style={{ color: 'var(--text-subtle)' }}>
            <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            Encrypted peer-to-peer WebRTC room
          </p>
        </form>
      </main>
    </div>
  );
};
