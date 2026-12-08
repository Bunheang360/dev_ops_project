import { useEffect, useState } from 'react';
import { getSocket } from '@/lib/socket';

export type SocketStatus = 'connected' | 'reconnecting';

/**
 * Whether realtime updates are currently arriving.
 *
 * Without this the board silently stops updating on a dropped socket and looks
 * identical to a board where nobody else is working — the user keeps trusting
 * stale data. Socket.IO reconnects on its own, so the only job here is to say
 * so while it happens.
 */
export function useSocketStatus(): SocketStatus {
  const [status, setStatus] = useState<SocketStatus>(() =>
    getSocket().connected ? 'connected' : 'reconnecting',
  );

  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => setStatus('connected');
    const onDisconnect = () => setStatus('reconnecting');

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.io.on('reconnect', onConnect);

    // The listeners above only fire on a *change*; sync once in case the socket
    // settled between the initial state and this effect running.
    setStatus(socket.connected ? 'connected' : 'reconnecting');

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.io.off('reconnect', onConnect);
    };
  }, []);

  return status;
}
