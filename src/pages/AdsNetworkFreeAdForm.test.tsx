import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ok, fail, renderPage } from '../test/api';

const api = vi.hoisted(() => ({
  uploadFile: vi.fn(),
  createFreeAd: vi.fn(),
  getAdsCampaign: vi.fn(),
  updateAdsCampaign: vi.fn(),
  submitAdsCampaign: vi.fn(),
  generateSettingsFileUrl: vi.fn((id: string) => `/files/${id}`),
}));
vi.mock('../services/SBCApiService', () => ({ sbcApiService: api }));
vi.mock('../hooks/useIsMember', () => ({ useIsMember: () => true }));

import AdsNetworkFreeAdForm from './AdsNetworkFreeAdForm';

beforeEach(() => {
  vi.clearAllMocks();
  api.uploadFile.mockResolvedValue(ok({ fileId: 'upload/paul.jpg' }));
  api.createFreeAd.mockResolvedValue(ok({ _id: 'c1', status: 'pending_review' }));
  // jsdom has no object URLs; the preview needs one.
  URL.createObjectURL = vi.fn(() => 'blob:preview');
});

const fillAndPick = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Avis de recherche' }));
  await userEvent.type(screen.getByPlaceholderText(/Paul, 12 ans/), 'Avis de recherche — Paul');
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  await userEvent.upload(input, new File(['x'], 'paul.jpg', { type: 'image/jpeg' }));
};

// Rufus (2026-12-19): free ads for an avis de recherche or a collecte, with the SBC band.
describe('annonce solidaire', () => {
  it('shows the SBC band under the chosen picture', async () => {
    renderPage(<AdsNetworkFreeAdForm />);
    await fillAndPick();
    expect(screen.getByText(/Avec SBC, gagne de l'argent/)).toBeInTheDocument();
  });

  it('asks for a number to call before sending anything', async () => {
    renderPage(<AdsNetworkFreeAdForm />);
    await fillAndPick();
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer à la validation' }));
    expect(await screen.findByText('Indiquez le numéro à appeler.')).toBeInTheDocument();
    expect(api.uploadFile).not.toHaveBeenCalled();
    expect(api.createFreeAd).not.toHaveBeenCalled();
  });

  it('uploads the visual and creates the free ad, with no payment', async () => {
    renderPage(<AdsNetworkFreeAdForm />);
    await fillAndPick();
    await userEvent.type(screen.getByPlaceholderText(/Numéro à appeler/), '+237 699 00 00 00');
    await userEvent.click(screen.getByRole('button', { name: 'Cameroun' }));
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer à la validation' }));

    await waitFor(() => expect(api.createFreeAd).toHaveBeenCalledTimes(1));
    expect(api.createFreeAd.mock.calls[0][0]).toMatchObject({
      category: 'avis_de_recherche',
      title: 'Avis de recherche — Paul',
      mediaFileId: 'upload/paul.jpg',
      contactPhone: '+237 699 00 00 00',
      targeting: { countries: ['CM'] },
    });
  });

  it('turns cities typed with commas into separate cities', async () => {
    renderPage(<AdsNetworkFreeAdForm />);
    await fillAndPick();
    await userEvent.type(screen.getByPlaceholderText(/Numéro à appeler/), '699000000');
    // Typed in one go and saved without tapping « Ajouter », as a member did on prod.
    await userEvent.type(screen.getByPlaceholderText('Ville, ex. Douala'), 'Douala, Yaounde,buea');
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer à la validation' }));

    await waitFor(() => expect(api.createFreeAd).toHaveBeenCalledTimes(1));
    expect(api.createFreeAd.mock.calls[0][0].targeting.cities).toEqual(['Douala', 'Yaounde', 'buea']);
  });

  it("shows the server's refusal", async () => {
    api.createFreeAd.mockResolvedValue(fail(409, 'Vous avez déjà une annonce solidaire en attente ou en cours de diffusion.'));
    renderPage(<AdsNetworkFreeAdForm />);
    await fillAndPick();
    await userEvent.type(screen.getByPlaceholderText(/Numéro à appeler/), '699000000');
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer à la validation' }));
    expect(await screen.findByText(/déjà une annonce solidaire/)).toBeInTheDocument();
  });
});
