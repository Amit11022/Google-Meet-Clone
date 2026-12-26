import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  AlertCircle,
} from 'lucide-react';
import { MeetingPointLogo } from '../components/MeetingPointLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/meeting';

type DeviceStatus = 'loading' | 'ready' | 'denied' | 'missing';

/**
 * Google Meet-inspired pre-join lobby ("Ready to join?"):
 * Large 16:9 dark preview with centered circular mic/cam buttons on bottom,
 * compact rounded-full device selectors below, and clean right-hand join panel.
 */
export const LobbyPage: React.FC = () => {
  const { code = 'kpm-qzrt-vbn' } = useParams<{ code: string }>();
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

  useEffect(() => {
    let cancelled = false;

    async function startPreview() {
      stopStream();
      setDeviceStatus('loading');
      setStatusMessage('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setDeviceStatus('missing');
        setStatusMessage('Camera and microphone require HTTPS or localhost.');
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
        stream.getAudioTracks().forEach((t) => (t.enabled = isMicOn));
        stream.getVideoTracks().forEach((t) => (t.enabled = isCameraOn));

        const devices = await navigator.mediaDevices.enumerateDevices();
        setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
        setAudioDevices(devices.filter((d) => d.kind === 'audioinput'));
        setOutputDevices(devices.filter((d) => d.kind === 'audiooutput'));
        setDeviceStatus('ready');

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
            'Camera and microphone are blocked. Allow access in your browser bar, or join without them.'
          );
        } else {
          setDeviceStatus('missing');
          setStatusMessage('No camera or microphone found. You can still join to listen and chat.');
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

  useEffect(() => {
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = isMicOn));
  }, [isMicOn]);

  useEffect(() => {
    streamRef.current?.getVideoTracks().forEach((t) => (t.enabled = isCameraOn));
  }, [isCameraOn]);

  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    const finalName = displayName.trim() || user?.name || 'Guest';
    if (finalName.length < 2) {
      setJoinError('Please enter a name (at least 2 characters).');
      return;
    }

    setJoining(true);
    try {
      // Ensure the user holds a valid JWT (guest token if not signed in)
      if (!user) {
        await joinAsGuest(finalName);
      }
      stopStream();
      navigate(`/room/${code}`, {
        state: {
          displayName: finalName,
          isMicOn: deviceStatus === 'ready' ? isMicOn : false,
          isCameraOn: deviceStatus === 'ready' ? isCameraOn : false,
          waitingRoom,
        },
      });
    } catch {
      setJoinError('Could not reach the server. Please make sure the backend is running.');
    } finally {
      setJoining(false);
    }
  };

  const showVideo = deviceStatus === 'ready' && isCameraOn;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="h-16 px-4 sm:px-6 flex items-center justify-between">
        <Link to="/" className="inline-flex items-center focus-visible:rounded-lg">
          <MeetingPointLogo size={30} />
        </Link>
        <div className="flex items-center gap-3">
          {user?.email && (
            <span className="hidden sm:inline text-sm" style={{ color: 'var(--text-muted)' }}>
              {user.email}
            </span>
          )}
          <ThemeToggle />
          <div
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-xs font-semibold text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {getInitials(displayName || user?.name || 'G')}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 lg:py-10 grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left: Google Meet-style preview tile */}
        <div className="lg:col-span-8 space-y-3">
          <div
            className="relative aspect-video rounded-2xl overflow-hidden flex items-center justify-center"
            style={{ backgroundColor: '#202124', boxShadow: 'var(--shadow-md)' }}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover -scale-x-100 ${showVideo ? 'block' : 'hidden'}`}
            />

            {/* Top-left subtle name label */}
            <div className="absolute top-3.5 left-4 px-2.5 py-1 rounded-md bg-black/35 text-white text-sm font-medium">
              {displayName.trim() || user?.name || 'You'}
            </div>

            {/* Bottom-left live audio indicator */}
            {deviceStatus === 'ready' && isMicOn && (
              <div
                className="absolute bottom-4 left-4 w-7 h-7 rounded-full bg-[#1d5fe6] flex items-center justify-center gap-0.5"
                aria-label={`Microphone level ${audioLevel}%`}
              >
                {[18, 42, 68].map((threshold, i) => (
                  <span
                    key={i}
                    className="w-[3px] rounded-full bg-white transition-all duration-75"
                    style={{
                      height: audioLevel >= threshold ? `${10 + (i === 1 ? 5 : 0)}px` : '4px',
                    }}
                  />
                ))}
              </div>
            )}

            {!showVideo && (
              <div className="text-center px-6 text-[#e8eaed]">
                {deviceStatus === 'loading' ? (
                  <p className="text-[20px] font-normal">Camera is starting…</p>
                ) : (
                  <>
                    <p className="text-[22px] font-normal">
                      {deviceStatus === 'ready' && !isCameraOn
                        ? 'Camera is off'
                        : deviceStatus === 'denied'
                        ? 'Check your browser permissions'
                        : 'Camera not found'}
                    </p>
                    {statusMessage && (
                      <p className="mt-2 text-sm max-w-md mx-auto text-[#9aa0a6]">
                        {statusMessage}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Centered bottom overlay mic & camera buttons */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-4">
              <button
                type="button"
                onClick={() => setIsMicOn((v) => !v)}
                aria-pressed={!isMicOn}
                aria-label={isMicOn ? 'Turn off microphone' : 'Turn on microphone'}
                className="w-14 h-14 rounded-full flex items-center justify-center transition cursor-pointer"
                style={{
                  backgroundColor: isMicOn ? 'transparent' : '#ea4335',
                  color: '#ffffff',
                  border: isMicOn ? '1px solid #ffffff' : '1px solid #ea4335',
                }}
              >
                {isMicOn ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
              </button>
              <button
                type="button"
                onClick={() => setIsCameraOn((v) => !v)}
                aria-pressed={!isCameraOn}
                aria-label={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
                className="w-14 h-14 rounded-full flex items-center justify-center transition cursor-pointer"
                style={{
                  backgroundColor: isCameraOn ? 'transparent' : '#ea4335',
                  color: '#ffffff',
                  border: isCameraOn ? '1px solid #ffffff' : '1px solid #ea4335',
                }}
              >
                {isCameraOn ? <Video className="w-6 h-6" /> : <VideoOff className="w-6 h-6" />}
              </button>
            </div>
          </div>

          {/* Compact pill device selectors directly under preview */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label className="relative flex-1 min-w-[160px]">
              <span className="sr-only">Microphone</span>
              <Mic
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <select
                value={selectedAudio}
                onChange={(e) => setSelectedAudio(e.target.value)}
                disabled={audioDevices.length === 0}
                className="w-full h-9 rounded-full pl-8 pr-3 text-xs input-field truncate"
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

            <label className="relative flex-1 min-w-[160px]">
              <span className="sr-only">Speaker</span>
              <Volume2
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <select
                value={selectedOutput}
                onChange={(e) => setSelectedOutput(e.target.value)}
                disabled={outputDevices.length === 0}
                className="w-full h-9 rounded-full pl-8 pr-3 text-xs input-field truncate"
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

            <label className="relative flex-1 min-w-[160px]">
              <span className="sr-only">Camera</span>
              <Video
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <select
                value={selectedVideo}
                onChange={(e) => setSelectedVideo(e.target.value)}
                disabled={videoDevices.length === 0}
                className="w-full h-9 rounded-full pl-8 pr-3 text-xs input-field truncate"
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
          </div>
        </div>

        {/* Right: Clean centered "Ready to join?" column */}
        <form onSubmit={handleJoinRoom} className="lg:col-span-4 text-center space-y-5">
          <div>
            <h1 className="text-[28px] sm:text-[32px] font-normal">Ready to join?</h1>
            <p className="mt-1.5 text-sm font-mono-code" style={{ color: 'var(--text-muted)' }}>
              {code}
            </p>
          </div>

          <div className="text-left max-w-xs mx-auto">
            <label htmlFor="lobby-name" className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-muted)' }}>
              Your name
            </label>
            <input
              id="lobby-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter your name"
              required
              className="w-full h-11 rounded-md px-3.5 text-sm input-field"
            />
          </div>

          {(navState.isCreator ?? true) && (
            <label className="flex items-center justify-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-muted)' }}>
              <input
                type="checkbox"
                checked={waitingRoom}
                onChange={(e) => setWaitingRoom(e.target.checked)}
                className="w-4 h-4 accent-[#1d5fe6]"
              />
              <span>Waiting room on for guests</span>
            </label>
          )}

          {(deviceStatus === 'denied' || deviceStatus === 'missing') && (
            <div
              className="flex items-center justify-center gap-1.5 text-xs px-3 py-2 rounded-xl max-w-xs mx-auto"
              style={{ backgroundColor: 'var(--amber-soft)', color: 'var(--amber)' }}
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>You can still join to listen and chat.</span>
            </div>
          )}

          {joinError && (
            <p
              role="alert"
              className="text-xs font-medium px-3 py-2 rounded-lg max-w-xs mx-auto"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {joinError}
            </p>
          )}

          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="submit"
              disabled={joining}
              className="h-12 px-8 rounded-full text-sm font-medium btn-primary cursor-pointer"
            >
              {joining ? 'Joining…' : 'Join now'}
            </button>
            <Link
              to="/"
              className="h-12 px-5 rounded-full text-sm font-medium btn-secondary inline-flex items-center"
            >
              Cancel
            </Link>
          </div>
        </form>
      </main>
    </div>
  );
};
