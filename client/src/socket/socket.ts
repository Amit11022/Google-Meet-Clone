import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@meeting-point/shared';

export type MeetingSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL
  ? String(import.meta.env.VITE_SOCKET_URL)
  : undefined;

/**
 * Creates an authenticated Socket.IO client connection.
 * Passing the JWT inside `auth.token` matches the server's handshake middleware.
 */
export function createMeetingSocket(token: string): MeetingSocket {
  return io(SOCKET_URL, {
    auth: { token },
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    transports: ['websocket', 'polling'],
  });
}
