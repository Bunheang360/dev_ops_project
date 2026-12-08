import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ServerEvent, type BroadcastEnvelope } from '@worksync/shared';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import type { NotificationsResponse, WorkNotification } from '@/lib/types';

const notificationKey = (orgSlug: string | undefined, recipientId: string | undefined) =>
  ['notifications', orgSlug, recipientId] as const;

export function useNotifications(
  orgSlug: string | undefined,
  organizationId: string | undefined,
  recipientId: string | undefined,
) {
  const queryClient = useQueryClient();
  const key = notificationKey(orgSlug, recipientId);
  const query = useQuery({
    queryKey: key,
    queryFn: () => api.get<NotificationsResponse>(`/organizations/${orgSlug}/notifications`),
    enabled: Boolean(orgSlug) && Boolean(organizationId) && Boolean(recipientId),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!orgSlug || !organizationId || !recipientId) return;
    const socket = getSocket();
    if (!socket.connected) socket.connect();
    const activeKey = notificationKey(orgSlug, recipientId);

    function onCreated(envelope: BroadcastEnvelope<WorkNotification>) {
      queryClient.setQueryData<NotificationsResponse>(activeKey, (current) => {
        if (
          envelope.payload.organizationId !== organizationId ||
          envelope.payload.recipientId !== recipientId
        )
          return current;
        if (!current) return { items: [envelope.payload], unreadCount: 1 };
        if (current.items.some((item) => item.id === envelope.payload.id)) return current;
        return {
          items: [envelope.payload, ...current.items].slice(0, 40),
          unreadCount: current.unreadCount + 1,
        };
      });
    }

    socket.on(ServerEvent.NotificationCreated, onCreated);
    return () => {
      socket.off(ServerEvent.NotificationCreated, onCreated);
    };
  }, [organizationId, orgSlug, queryClient, recipientId]);

  const markRead = useMutation({
    mutationFn: (notificationId: string) =>
      api.patch<WorkNotification>(`/organizations/${orgSlug}/notifications/${notificationId}/read`),
    onSuccess: (notification) => {
      queryClient.setQueryData<NotificationsResponse>(key, (current) => {
        if (!current) return current;
        const wasUnread = current.items.some(
          (item) => item.id === notification.id && item.readAt === null,
        );
        return {
          items: current.items.map((item) => (item.id === notification.id ? notification : item)),
          unreadCount: Math.max(0, current.unreadCount - (wasUnread ? 1 : 0)),
        };
      });
    },
    onError: () => toast.error('Could not update that notification. Try again.'),
  });

  const markAllRead = useMutation({
    mutationFn: () =>
      api.post<{ count: number }>(`/organizations/${orgSlug}/notifications/read-all`),
    onSuccess: () => {
      const readAt = new Date().toISOString();
      queryClient.setQueryData<NotificationsResponse>(key, (current) =>
        current
          ? {
              items: current.items.map((item) => ({ ...item, readAt: item.readAt ?? readAt })),
              unreadCount: 0,
            }
          : current,
      );
    },
    onError: () => toast.error('Could not mark notifications as read. Try again.'),
  });

  return { ...query, markRead, markAllRead };
}
