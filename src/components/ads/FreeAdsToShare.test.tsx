import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ok, renderPage } from '../../test/api';

const api = vi.hoisted(() => ({
  getFreeAdsToShare: vi.fn(),
  generateThumbnailUrl: vi.fn((id: string) => `/thumb/${id}`),
  generateSettingsFileUrl: vi.fn((id: string) => `/files/${id}`),
  generateStreamedFileUrl: vi.fn((id: string) => `/stream/${id}`),
}));
vi.mock('../../services/SBCApiService', () => ({ sbcApiService: api }));

import FreeAdsToShare from './FreeAdsToShare';

const AD = {
  _id: 'a1',
  title: 'Avis de recherche — Paul, 12 ans',
  description: 'Disparu le 12/12 à Douala.',
  categoryLabel: 'Avis de recherche',
  mediaFileId: 'watermarked/paul.jpg',
  mediaType: 'image' as const,
  endsAt: '2026-12-26T10:00:00.000Z',
  shareUrl: 'https://sniperbuisnesscenter.com/a/abc123?ref=REF42',
  shareCaption: 'Aidez-nous à retrouver Paul\n\nhttps://sniperbuisnesscenter.com/a/abc123?ref=REF42',
};

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});

// Rufus (2026-12-19): free ads go to every diffuseur, who just post them — no acceptance, no proof.
describe('annonces solidaires à partager', () => {
  it('lists the free ads with their visual', async () => {
    api.getFreeAdsToShare.mockResolvedValue(ok([AD]));
    renderPage(<FreeAdsToShare />);
    expect(await screen.findByText('Annonces solidaires à partager')).toBeInTheDocument();
    expect(screen.getByText(AD.title)).toBeInTheDocument();
    expect(screen.getByText('Avis de recherche')).toBeInTheDocument();
    expect(screen.getByAltText(AD.title)).toHaveAttribute('src', '/thumb/watermarked/paul.jpg');
  });

  it('shares the text with their link, with nothing to accept or verify', async () => {
    api.getFreeAdsToShare.mockResolvedValue(ok([AD]));
    renderPage(<FreeAdsToShare />);
    await userEvent.click(await screen.findByRole('button', { name: 'Partager' }));

    const sheet = screen.getByRole('dialog', { name: "Partager l'annonce solidaire" });
    expect(sheet).toHaveTextContent('?ref=REF42');
    expect(screen.getByRole('button', { name: 'Partager sur WhatsApp' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Télécharger l'image/ })).toHaveAttribute('href', '/stream/watermarked/paul.jpg');
    expect(screen.queryByText(/J'ai publié/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Accepter|vérifi(er|ez)/i)).not.toBeInTheDocument();
  });

  it('shows nothing when there is no free ad', async () => {
    api.getFreeAdsToShare.mockResolvedValue(ok([]));
    const { container } = renderPage(<FreeAdsToShare />);
    await new Promise(r => setTimeout(r, 20));
    expect(container).toBeEmptyDOMElement();
  });
});
