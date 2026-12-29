import React, { useEffect, useRef } from 'react';
import { Hand, MicOff, RefreshCw, WifiOff } from 'lucide-react';
import type { ParticipantState } from '@meeting-point/shared';
import type { PeerConnectionStatus } from '../media/MediaEngine';
import { getInitials } from '../utils/meeting';

interface VideoTileProps {
  participant: ParticipantState;
  stream: MediaStream | null;
  isSelf: boolean;
  avatarColor: string;
  connectionStatus?: PeerConnectionStatus;
  onRetryConnection?: () => void;
  large?: boolean;
  compact?: boolean;
  /** Disable mirroring when rendering a local screen share instead of camera. */
  mirror?: boolean;
}

/**
 * Renders a single participant tile with live WebRTC video/audio when available,
 * gracefully falling back to a crisp initials avatar when camera is off or unavailable.
 */
export const VideoTile: React.FC<VideoTileProps> = ({
  participant,
  stream,
  isSelf,
  avatarColor,
  connectionStatus,
  onRetryConnection,
  large,
  compact,
  mirror,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      void el.play().catch(() => {
        // Autoplay policies may require user interaction if muted=false on fresh tab
      });
    } else {
      el.srcObject = null;
    }
  }, [stream]);

  const hasLiveVideo =
    Boolean(stream && stream.getVideoTracks().some((t) => t.readyState === 'live')) &&
    (participant.isCameraOn || participant.isSharingScreen);

  const shouldMirror = mirror ?? (isSelf && !participant.isSharingScreen);

  return (
    <div
      className="relative w-full h-full rounded-xl overflow-hidden flex items-center justify-center min-h-[120px]"
      style={{
        backgroundColor: '#3c4043',
        opacity: participant.connected ? 1 : 0.65,
      }}
    >
      {/* Keep the video/audio element mounted so remote audio keeps playing even when camera is off */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isSelf}
        className={`absolute inset-0 w-full h-full ${
          participant.isSharingScreen ? 'object-contain bg-[#131314]' : 'object-cover'
        } ${shouldMirror ? '-scale-x-100' : ''} ${hasLiveVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      />

      {!hasLiveVideo && (
        <div
          className={`rounded-full flex items-center justify-center font-medium text-white select-none ${
            large
              ? 'w-28 h-28 text-3xl'
              : compact
              ? 'w-11 h-11 text-sm'
              : 'w-20 h-20 sm:w-24 sm:h-24 text-2xl'
          }`}
          style={{ backgroundColor: avatarColor }}
        >
          {getInitials(participant.name)}
        </div>
      )}

      {/* Top-left connection status pill for remote peers */}
      {!isSelf && (connectionStatus === 'reconnecting' || connectionStatus === 'failed') && (
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 text-[#fdd663] text-[11px] font-medium">
          <WifiOff className="w-3 h-3" />
          <span>{connectionStatus === 'failed' ? 'Connection failed' : 'Reconnecting…'}</span>
          {connectionStatus === 'failed' && onRetryConnection && (
            <button
              type="button"
              onClick={onRetryConnection}
              title="Retry connection"
              className="ml-1 inline-flex items-center hover:text-white cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Top-right muted mic indicator */}
      {!participant.isMicOn && (
        <span
          className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#202124]/65 flex items-center justify-center"
          title="Microphone off"
        >
          <MicOff className="w-3.5 h-3.5 text-white" />
        </span>
      )}

      {participant.isHandRaised && participant.isMicOn && (
        <span
          className="absolute top-2.5 right-2.5 px-2 py-1 rounded-full bg-[#202124]/75 text-[#fdd663] text-xs inline-flex items-center gap-1"
          title="Hand raised"
        >
          <Hand className="w-3.5 h-3.5" />
        </span>
      )}

      {/* Bottom-left participant name */}
      <span className="absolute bottom-3 left-3.5 text-[13px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] truncate max-w-[80%]">
        {participant.name}
        {isSelf ? ' (You)' : ''}
        {!participant.connected ? ' · reconnecting' : ''}
      </span>
    </div>
  );
};
