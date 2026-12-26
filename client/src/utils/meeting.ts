/**
 * Generates a familiar 3-part meeting code like `kpm-qzrt-vbn`
 * (easy to read aloud and paste into the join bar).
 */
const LETTERS = 'abcdefghijkmnpqrstuvwxyz';

function randomGroup(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  }
  return out;
}

export function generateMeetingCode(): string {
  return `${randomGroup(3)}-${randomGroup(4)}-${randomGroup(3)}`;
}

export function normalizeMeetingCode(input: string): string {
  const trimmed = input.trim();
  const parts = trimmed.split('/').filter(Boolean);
  const last = parts[parts.length - 1] ?? trimmed;
  return last.toLowerCase().replace(/[^a-z0-9-]/g, '');
}

export function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/**
 * Formats the live header clock like Google Meet: "5:50 PM • Sat, Dec 26"
 */
export function formatHeaderDateTime(date: Date): string {
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day = date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return `${time} • ${day}`;
}

export function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
