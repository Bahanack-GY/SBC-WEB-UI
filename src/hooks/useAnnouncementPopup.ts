import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { sbcApiService } from '../services/SBCApiService';
import { handleApiResponse } from '../utils/apiHelpers';
import { useAuth } from '../contexts/AuthContext';

export type AnnouncementPopup = { id: string; title: string; body: string; url?: string; cta: string };

export const announcementKey = ['announcement-popup'] as const;

/**
 * Where an announcement may open: the pages a member arrives on or browses.
 * Never over a payment, a withdrawal, a form or a conversation.
 */
const PAGES = [
  '/', '/abonnement', '/marketplace', '/formations', '/classement', '/contacts', '/filleuls', '/partenaire',
  '/profile', '/events', '/ads-network', '/ads-network/annonceur', '/invest', '/notifications', '/aide',
];

// Closed by this member on this phone. The server remembers too; this covers
// a member who closed it without a connection.
const closedKey = (userId: string) => `sbc.announcements.closed.${userId}`;
const closedHere = (userId: string): string[] => {
  try { return JSON.parse(localStorage.getItem(closedKey(userId)) || '[]'); } catch { return []; }
};
const rememberClosed = (userId: string, id: string) => {
  try { localStorage.setItem(closedKey(userId), JSON.stringify([...closedHere(userId).filter(x => x !== id), id].slice(-30))); } catch { /* private mode */ }
};

/** The announcement to show on this page now (null = none), and how to close it. */
export function useAnnouncementPopup() {
  const { isAuthenticated, user } = useAuth();
  const userId = String(user?._id ?? user?.id ?? 'me');
  const { pathname } = useLocation();
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: announcementKey,
    queryFn: async (): Promise<AnnouncementPopup | null> => handleApiResponse(await sbcApiService.announcementPopup())?.popup ?? null,
    enabled: isAuthenticated && PAGES.includes(pathname),
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  // A push just arrived with the app open: it may be an announcement.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'sbc-push') queryClient.invalidateQueries({ queryKey: announcementKey });
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [queryClient]);

  const announcement = isAuthenticated && PAGES.includes(pathname) && data && !closedHere(userId).includes(data.id) ? data : null;

  const close = (opened: boolean) => {
    if (!announcement) return;
    rememberClosed(userId, announcement.id);
    // One per visit: an older one waits for the next time the app asks.
    queryClient.setQueryData(announcementKey, null);
    void sbcApiService.announcementSeen(announcement.id, opened).catch(() => undefined);
  };

  return { announcement, close };
}
