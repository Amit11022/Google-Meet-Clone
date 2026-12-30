export interface ScreenShareSession {
  stream: MediaStream;
  videoTrack: MediaStreamTrack;
  stop: () => void;
}

/**
 * Starts a display capture session via `navigator.mediaDevices.getDisplayMedia`.
 *
 * Returns `null` cleanly if the user cancels the browser picker dialog.
 * Throws a descriptive Error if the browser does not support screen sharing.
 *
 * Attach `videoTrack.addEventListener('ended', ...)` so clicking the browser's
 * built-in "Stop sharing" bar automatically reverts back to the camera track.
 */
export async function startScreenShare(): Promise<ScreenShareSession | null> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    throw new Error('Screen sharing is not supported in this browser.');
  }

  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: { ideal: 30, max: 30 },
      },
      // Audio capture can be enabled later for tab-audio sharing if desired
      audio: false,
    });

    const videoTrack = stream.getVideoTracks()[0];
    if (!videoTrack) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }

    // Hint encoder to preserve sharp text/UI edges over motion smoothness
    if ('contentHint' in videoTrack) {
      try {
        videoTrack.contentHint = 'detail';
      } catch {
        // Ignore read-only implementations
      }
    }

    const stop = () => {
      stream.getTracks().forEach((t) => t.stop());
    };

    return { stream, videoTrack, stop };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    // User clicked Cancel or dismissed the browser picker — not an error
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return null;
    }
    throw err instanceof Error ? err : new Error('Failed to start screen sharing.');
  }
}
