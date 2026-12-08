import { useEffect, useState } from 'react';
import { ServerEvent } from '@worksync/shared';
import { getSocket } from '@/lib/socket';
import { Avatar } from '@/components/ui/primitives';
import { Tooltip } from '@/components/ui/tooltip';
import { useAuth } from '@/stores/auth';

interface PresenceEntry {
  userId: string;
  name: string;
  avatarUrl: string | null;
}

/** Who else currently has this board open. State snapshots, not enveloped — see RealtimeGateway.broadcastPresence. */
export function PresenceBar() {
  const [entries, setEntries] = useState<PresenceEntry[]>([]);
  const currentUserId = useAuth((s) => s.user?.id);

  useEffect(() => {
    const socket = getSocket();
    function onPresence(list: PresenceEntry[]) {
      setEntries(list);
    }
    socket.on(ServerEvent.PresenceState, onPresence);
    return () => {
      socket.off(ServerEvent.PresenceState, onPresence);
    };
  }, []);

  const others = Array.from(
    new Map(
      entries
        .filter((entry) => entry.userId !== currentUserId)
        .map((entry) => [entry.userId, entry]),
    ).values(),
  );
  if (others.length === 0) return null;

  const names = others.map((e) => e.name).join(', ');

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center -space-x-1.5">
        {others.slice(0, 5).map((entry) => (
          // Per-avatar rather than one title on the row, so hovering a specific
          // face names that person instead of listing everyone.
          <Tooltip key={entry.userId} content={entry.name}>
            <span className="rounded-full">
              <Avatar
                name={entry.name}
                src={entry.avatarUrl}
                seed={entry.userId}
                className="size-7 ring-2 ring-[var(--surface)]"
              />
            </span>
          </Tooltip>
        ))}
        {others.length > 5 ? (
          <Tooltip content={names}>
            <span className="ml-2 text-xs text-muted">+{others.length - 5}</span>
          </Tooltip>
        ) : null}
      </div>

      {/* Avatars are decorative to assistive tech; this is the actual answer. */}
      <span className="sr-only">
        {others.length === 1
          ? `${names} is also viewing this board`
          : `${names} are also viewing this board`}
      </span>
    </div>
  );
}
