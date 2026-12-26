import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketAck,
  RoomJoinedPayload,
} from '@meeting-point/shared';

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let mongo: MongoMemoryServer;
let baseUrl: string;
let closeServer: () => Promise<void>;

function connectSocket(token: string): Promise<TestSocket> {
  return new Promise((resolve, reject) => {
    const s: TestSocket = createClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    s.once('connect', () => resolve(s));
    s.once('connect_error', (err) => {
      s.close();
      reject(err);
    });
  });
}

describe('Meeting Point Server — Auth, Meetings & Socket.IO Signaling', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'vitest-secret-key-at-least-16-chars-long';
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    const { createAppServer } = await import('../src/app.js');
    const { httpServer, io, roomManager } = createAppServer();
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
    const addr = httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind test server');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    closeServer = async () => {
      roomManager.dispose();
      io.close();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    };
  }, 30_000);

  afterAll(async () => {
    await closeServer?.();
    await mongoose.disconnect();
    await mongo?.stop();
  });

  it('registers user, issues JWT, creates meeting, and serves ICE config', async () => {
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Host User',
        email: 'host@example.com',
        password: 'password123',
      }),
    });
    expect(reg.status).toBe(201);
    const regData = (await reg.json()) as { token: string; user: { id: string } };
    expect(regData.token).toBeTruthy();

    const ice = await fetch(`${baseUrl}/api/config/ice`, {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    expect(ice.status).toBe(200);
    const iceData = (await ice.json()) as { iceServers: unknown[] };
    expect(iceData.iceServers.length).toBeGreaterThan(0);

    const create = await fetch(`${baseUrl}/api/meetings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.token}`,
      },
      body: JSON.stringify({ code: 'tst-meet-one', title: 'Test Room', waitingRoomEnabled: true }),
    });
    expect(create.status).toBe(201);
  });

  it('rejects unauthenticated Socket.IO connections', async () => {
    await expect(connectSocket('')).rejects.toThrow('AUTH_REQUIRED');
  });

  it('enforces waiting room admission, chat, validation, and host-only permissions', async () => {
    // Login host
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'host@example.com', password: 'password123' }),
    });
    const hostAuth = (await loginRes.json()) as { token: string; user: { id: string } };

    // Guest token
    const guestRes = await fetch(`${baseUrl}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Guest Sam' }),
    });
    const guestAuth = (await guestRes.json()) as { token: string; user: { id: string } };

    const hostSocket = await connectSocket(hostAuth.token);
    const guestSocket = await connectSocket(guestAuth.token);

    try {
      // 1. Host joins directly
      const hostJoinAck = await new Promise<SocketAck<{ status: string; room?: RoomJoinedPayload }>>(
        (resolve) => {
          hostSocket.emit('room:join', { roomCode: 'tst-meet-one' }, resolve);
        }
      );
      expect(hostJoinAck.ok).toBe(true);
      expect(hostJoinAck.data?.status).toBe('joined');

      // 2. Guest enters waiting room
      const waitingNotice = new Promise<{ waiting: Array<{ peerId: string }> }>((resolve) => {
        hostSocket.once('waiting:updated', resolve);
      });
      const guestJoinAck = await new Promise<SocketAck<{ status: string }>>((resolve) => {
        guestSocket.emit('room:join', { roomCode: 'tst-meet-one' }, resolve);
      });
      expect(guestJoinAck.ok).toBe(true);
      expect(guestJoinAck.data?.status).toBe('waiting');
      const waitingList = await waitingNotice;
      expect(waitingList.waiting[0]?.peerId).toBe(guestAuth.user.id);

      // 3. Non-host cannot admit themselves
      const spoofAdmit = await new Promise<SocketAck>((resolve) => {
        guestSocket.emit(
          'host:admit',
          { roomCode: 'tst-meet-one', targetPeerId: guestAuth.user.id },
          resolve
        );
      });
      expect(spoofAdmit.ok).toBe(false);
      expect(spoofAdmit.error?.code).toBe('FORBIDDEN');

      // 4. Host admits guest
      const guestJoinedPromise = new Promise<RoomJoinedPayload>((resolve) => {
        guestSocket.once('room:joined', resolve);
      });
      const admitAck = await new Promise<SocketAck>((resolve) => {
        hostSocket.emit(
          'host:admit',
          { roomCode: 'tst-meet-one', targetPeerId: guestAuth.user.id },
          resolve
        );
      });
      expect(admitAck.ok).toBe(true);
      const guestSnapshot = await guestJoinedPromise;
      expect(guestSnapshot.participants).toHaveLength(2);

      // 5. Chat message validation & delivery
      const emptyChat = await new Promise<SocketAck>((resolve) => {
        guestSocket.emit('chat:send', { roomCode: 'tst-meet-one', text: '   ' }, resolve);
      });
      expect(emptyChat.ok).toBe(false);

      const chatReceived = new Promise<{ text: string }>((resolve) => {
        hostSocket.once('chat:message', resolve);
      });
      const goodChat = await new Promise<SocketAck>((resolve) => {
        guestSocket.emit('chat:send', { roomCode: 'tst-meet-one', text: 'Hello host!' }, resolve);
      });
      expect(goodChat.ok).toBe(true);
      expect((await chatReceived).text).toBe('Hello host!');

      // 6. Non-host cannot remove host or start recording
      const spoofRemove = await new Promise<SocketAck>((resolve) => {
        guestSocket.emit(
          'host:remove',
          { roomCode: 'tst-meet-one', targetPeerId: hostAuth.user.id },
          resolve
        );
      });
      expect(spoofRemove.ok).toBe(false);
      expect(spoofRemove.error?.code).toBe('FORBIDDEN');

      const spoofRec = await new Promise<SocketAck>((resolve) => {
        guestSocket.emit('recording:start', { roomCode: 'tst-meet-one' }, resolve);
      });
      expect(spoofRec.ok).toBe(false);
      expect(spoofRec.error?.code).toBe('FORBIDDEN');

      // 7. Host removes guest
      const removedEvent = new Promise<{ roomCode: string }>((resolve) => {
        guestSocket.once('room:removed', resolve);
      });
      const removeAck = await new Promise<SocketAck>((resolve) => {
        hostSocket.emit(
          'host:remove',
          { roomCode: 'tst-meet-one', targetPeerId: guestAuth.user.id },
          resolve
        );
      });
      expect(removeAck.ok).toBe(true);
      expect((await removedEvent).roomCode).toBe('tst-meet-one');
    } finally {
      hostSocket.close();
      guestSocket.close();
    }
  });
});
