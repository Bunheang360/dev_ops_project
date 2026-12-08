import { io, type Socket } from 'socket.io-client';
import { getAccessToken } from './api';

/**
 * One socket for the whole app, created lazily on first use. Connects to the
 * page's own origin (proxied to the API in dev, same convention as `/api` in
 * `lib/api.ts`) rather than a hardcoded host.
 *
 * The `auth` callback form re-reads the current access token from `api.ts`'s
 * closure on every (re)connect attempt, so a token refreshed mid-session is
 * picked up automatically without the socket layer needing to know refresh
 * happened at all.
 */
let socket: Socket | null = null;

export function getSocket(): Socket {
  socket ??= io({
    path: '/socket.io',
    autoConnect: false,
    auth: (cb) => cb({ token: getAccessToken() }),
  });
  return socket;
}

/**
 * Ends the authenticated socket identity, including every private room joined
 * by that connection. The next session creates a fresh socket and handshake.
 */
export function resetSocket(): void {
  if (!socket) return;
  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
}
