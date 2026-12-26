import type {
  AuthResponseDTO,
  IceConfigResponseDTO,
  MeetingDTO,
  UserDTO,
} from '@meeting-point/shared';

const API_BASE = import.meta.env.VITE_API_URL ? String(import.meta.env.VITE_API_URL).replace(/\/$/, '') : '';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = data?.error;
    throw new ApiError(
      err?.message || `Request failed (${res.status})`,
      err?.code || 'REQUEST_FAILED',
      res.status
    );
  }

  return data as T;
}

export const api = {
  register(payload: { name: string; email: string; password: string }) {
    return request<AuthResponseDTO>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  login(payload: { email: string; password: string }) {
    return request<AuthResponseDTO>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  guest(name: string) {
    return request<AuthResponseDTO>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },
  me(token: string) {
    return request<{ user: UserDTO }>('/api/auth/me', {}, token);
  },
  listMeetings(token: string) {
    return request<{ meetings: MeetingDTO[] }>('/api/meetings', {}, token);
  },
  createMeeting(
    token: string,
    payload: { code?: string; title?: string; waitingRoomEnabled?: boolean }
  ) {
    return request<{ meeting: MeetingDTO }>(
      '/api/meetings',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },
  getMeeting(code: string) {
    return request<{ meeting: MeetingDTO }>(`/api/meetings/${encodeURIComponent(code)}`);
  },
  getIceConfig(token: string) {
    return request<IceConfigResponseDTO>('/api/config/ice', {}, token);
  },
};
