/**
 * Generates a readable Canopy meeting code like `oak-492-fin`
 * (easy to say aloud and share in chat).
 */
const WORDS = [
  'oak', 'pine', 'fern', 'moss', 'vale', 'cove', 'reed', 'elm',
  'birch', 'cedar', 'sage', 'wren', 'brook', 'glade', 'ridge', 'grove',
];

export function generateMeetingCode(): string {
  const a = WORDS[Math.floor(Math.random() * WORDS.length)];
  const b = Math.floor(100 + Math.random() * 900);
  const c = WORDS[Math.floor(Math.random() * WORDS.length)];
  return `${a}-${b}-${c}`;
}

export function normalizeMeetingCode(input: string): string {
  const trimmed = input.trim();
  // Support pasting a full invite URL like http://localhost:5173/lobby/oak-492-fin
  const parts = trimmed.split('/').filter(Boolean);
  const last = parts[parts.length - 1] ?? trimmed;
  return last.toLowerCase().replace(/[^a-z0-9-]/g, '');
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || '?';
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
