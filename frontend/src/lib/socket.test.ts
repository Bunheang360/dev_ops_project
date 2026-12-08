import { io } from 'socket.io-client';
import { describe, expect, it, vi } from 'vitest';
import { getSocket, resetSocket } from './socket';

vi.mock('socket.io-client', () => ({ io: vi.fn() }));
vi.mock('./api', () => ({ getAccessToken: vi.fn(() => 'access-token') }));

function fakeSocket() {
  return {
    removeAllListeners: vi.fn(),
    disconnect: vi.fn(),
  };
}

describe('socket identity lifecycle', () => {
  it('disconnects the previous identity and creates a fresh socket for the next session', () => {
    const first = fakeSocket();
    const second = fakeSocket();
    vi.mocked(io)
      .mockReturnValueOnce(first as never)
      .mockReturnValueOnce(second as never);

    expect(getSocket()).toBe(first);
    expect(getSocket()).toBe(first);
    expect(io).toHaveBeenCalledTimes(1);

    resetSocket();

    expect(first.removeAllListeners).toHaveBeenCalledOnce();
    expect(first.disconnect).toHaveBeenCalledOnce();
    expect(getSocket()).toBe(second);
    expect(io).toHaveBeenCalledTimes(2);

    resetSocket();
  });
});
