import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fail, ok, renderPage } from '../../test/api';

const api = vi.hoisted(() => ({ announcementPopup: vi.fn(), announcementSeen: vi.fn(), listPublicEvents: vi.fn(), generateThumbnailUrl: () => '' }));
vi.mock('../../services/SBCApiService', () => ({ sbcApiService: api }));
const auth = vi.hoisted(() => ({ isAuthenticated: true, user: { _id: 'u1' } as Record<string, unknown> }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }));
const nav = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock('react-router-dom', async (orig) => ({ ...(await orig<typeof import('react-router-dom')>()), useNavigate: () => nav.navigate }));

const tour = vi.hoisted(() => ({ tourBusy: false }));
vi.mock('../common/TourProvider', () => ({ useTour: () => tour }));

import AnnouncementPopup from './AnnouncementPopup';
import NewEventPopup from '../events/NewEventPopup';

const invest = { id: 'a1', title: 'SBC Invest', body: 'C’est ouvert.\nDès 5 000 F.', url: '/invest', cta: 'Découvrir' };
const settled = () => waitFor(() => expect(api.announcementPopup).toHaveBeenCalled());

beforeEach(() => {
  localStorage.clear();
  nav.navigate.mockReset();
  tour.tourBusy = false;
  auth.isAuthenticated = true;
  auth.user = { _id: 'u1' };
  api.announcementPopup.mockReset().mockResolvedValue(ok({ popup: invest }));
  api.announcementSeen.mockReset().mockResolvedValue(ok(null));
  api.listPublicEvents.mockReset().mockResolvedValue(ok({ items: [{ _id: 'e1', slug: 'e1', title: 'Grand concert', startsAt: '2026-12-31', createdAt: '2026-12-01' }] }));
});

describe('the announcement popup', () => {
  it('opens, and its button leads to the page the admin chose', async () => {
    renderPage(<AnnouncementPopup />);
    expect(await screen.findByRole('dialog', { name: 'SBC Invest' })).toHaveAccessibleDescription(/C’est ouvert/);
    await userEvent.click(screen.getByRole('button', { name: 'Découvrir' }));
    expect(nav.navigate).toHaveBeenCalledWith('/invest');
    expect(api.announcementSeen).toHaveBeenCalledWith('a1', true);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes without leaving the page, and does not come back even if the server was not told', async () => {
    api.announcementSeen.mockRejectedValue(new Error('offline'));
    const first = renderPage(<AnnouncementPopup />);
    await userEvent.click(await screen.findByRole('button', { name: 'Fermer' }));
    expect(api.announcementSeen).toHaveBeenCalledWith('a1', false);
    expect(nav.navigate).not.toHaveBeenCalled();
    first.unmount();

    api.announcementPopup.mockClear();
    const again = renderPage(<AnnouncementPopup />);
    await settled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    again.unmount();

    // Another member on the same phone still gets it.
    auth.user = { _id: 'u2' };
    renderPage(<AnnouncementPopup />);
    expect(await screen.findByRole('dialog', { name: 'SBC Invest' })).toBeInTheDocument();
  });

  it('has one button when it leads nowhere else', async () => {
    api.announcementPopup.mockResolvedValue(ok({ popup: { ...invest, url: '/' } }));
    renderPage(<AnnouncementPopup />);
    expect(await screen.findByRole('button', { name: 'J’ai compris' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Découvrir' })).not.toBeInTheDocument();
  });

  it('waits while the guided tour is on screen', async () => {
    tour.tourBusy = true;
    renderPage(<AnnouncementPopup />);
    await settled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.announcementSeen).not.toHaveBeenCalled();
  });

  it.each(['/wallet', '/transaction-confirmation', '/chat', '/invest/comptes/1', '/connexion'])('never covers %s', async (route) => {
    renderPage(<AnnouncementPopup />, route);
    await new Promise(r => setTimeout(r, 30));
    expect(api.announcementPopup).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks nothing for a visitor, and stays quiet when there is none or the server fails', async () => {
    auth.isAuthenticated = false;
    renderPage(<AnnouncementPopup />).unmount();
    expect(api.announcementPopup).not.toHaveBeenCalled();
    auth.isAuthenticated = true;
    for (const answer of [ok({ popup: null }), fail(404, 'Not found')]) {
      api.announcementPopup.mockClear().mockResolvedValue(answer);
      const view = renderPage(<AnnouncementPopup />);
      await settled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it('comes before the new event popup, which waits its turn', async () => {
    renderPage(<><AnnouncementPopup /><NewEventPopup /></>);
    expect(await screen.findByRole('dialog', { name: 'SBC Invest' })).toBeInTheDocument();
    await waitFor(() => expect(api.listPublicEvents).toHaveBeenCalled());
    expect(screen.queryByText('Grand concert')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(await screen.findByText('Grand concert')).toBeInTheDocument();
  });
});
