export type LocalMediaOutcome =
  | 'ready'
  | 'audio-only'
  | 'denied'
  | 'missing'
  | 'error';

export interface LocalMediaResult {
  stream: MediaStream | null;
  outcome: LocalMediaOutcome;
  message: string;
}

/**
 * Acquires local camera and microphone gracefully with clear fallbacks:
 * 1. Tries audio + video together.
 * 2. If camera is missing or busy, falls back to audio-only.
 * 3. Returns descriptive status for denied permissions or missing hardware
 *    so the user can still enter the meeting to listen and chat.
 */
export async function acquireLocalMedia(options?: {
  wantAudio?: boolean;
  wantVideo?: boolean;
  audioDeviceId?: string;
  videoDeviceId?: string;
}): Promise<LocalMediaResult> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return {
      stream: null,
      outcome: 'missing',
      message: 'Camera and microphone access requires HTTPS or localhost.',
    };
  }

  const audioConstraint: boolean | MediaTrackConstraints = options?.audioDeviceId
    ? { deviceId: { exact: options.audioDeviceId } }
    : true;
  const videoConstraint: boolean | MediaTrackConstraints = options?.videoDeviceId
    ? { deviceId: { exact: options.videoDeviceId } }
    : { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' };

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: audioConstraint,
      video: videoConstraint,
    });
    stream.getAudioTracks().forEach((t) => {
      t.enabled = options?.wantAudio ?? true;
    });
    stream.getVideoTracks().forEach((t) => {
      t.enabled = options?.wantVideo ?? true;
    });
    return { stream, outcome: 'ready', message: '' };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        stream: null,
        outcome: 'denied',
        message:
          'Camera and microphone permissions were denied. You can still listen and chat, or allow access in your browser bar.',
      };
    }

    // Attempt audio-only fallback when camera is missing or in use by another app
    try {
      const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
      audioOnly.getAudioTracks().forEach((t) => {
        t.enabled = options?.wantAudio ?? true;
      });
      return {
        stream: audioOnly,
        outcome: 'audio-only',
        message: 'Camera unavailable — joined with microphone only.',
      };
    } catch {
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return {
          stream: null,
          outcome: 'missing',
          message: 'No camera or microphone detected. Joined in listen-only mode.',
        };
      }
      return {
        stream: null,
        outcome: 'error',
        message: 'Could not access your camera or microphone. Joined in listen-only mode.',
      };
    }
  }
}
