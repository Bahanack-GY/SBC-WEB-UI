import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { ok, renderPage } from '../../test/api';

vi.mock('../../services/animationApi', () => ({
  animationApi: {
    resolveChallenge: vi.fn(),
    challenge: vi.fn(),
    candidateByNumber: vi.fn(),
    me: vi.fn(),
    board: vi.fn(),
  },
  newIdempotencyKey: () => 'k',
}));

import { animationApi } from '../../services/animationApi';
import CandidatePage from './CandidatePage';

const api = animationApi as unknown as Record<string, ReturnType<typeof vi.fn>>;
const CHALLENGE = {
  _id: 'c1', slug: 'meilleur-outfit', name: 'Meilleur outfit', status: 'VOTING_OPEN',
  voting: { mode: 'FREE', voterScope: 'PRESENT', showVoteCounts: true },
  schedule: { votingClosesAt: new Date(Date.now() + 3_600_000).toISOString() }, packages: [],
};
const CANDIDATE = { _id: 'k1', number: 1, displayName: 'Awa', status: 'APPROVED', votes: 3 };

const render = () => renderPage(
  <Routes><Route path="/events/:slug/defis/:cslug/candidats/:number" element={<CandidatePage />} /></Routes>,
  '/events/rencontre/defis/meilleur-outfit/candidats/1',
);

describe('« présents uniquement » vote', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.resolveChallenge.mockResolvedValue(ok({ _id: 'c1' }));
    api.challenge.mockResolvedValue(ok(CHALLENGE));
    api.candidateByNumber.mockResolvedValue(ok(CANDIDATE));
    api.board.mockResolvedValue(ok({ entries: [] }));
  });

  it('a member not scanned at the entrance gets the reason and « Afficher mon billet », not « Acheter un billet »', async () => {
    api.me.mockResolvedValue(ok({
      candidacy: null, quota: null, canParticipate: { ok: true },
      canVote: { ok: false, code: 'PRESENCE_REQUIRED', message: 'Le vote est réservé aux personnes présentes : faites scanner votre billet à l’entrée, puis votez.' },
    }));
    render();
    expect(await screen.findByText(/réservé aux personnes présentes/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Afficher mon billet à l’entrée' })).toHaveAttribute('href', '/events/mes-billets');
    expect(screen.queryByRole('link', { name: 'Acheter un billet' })).not.toBeInTheDocument();
  });

  it('without a ticket the refusal still offers to buy one', async () => {
    api.me.mockResolvedValue(ok({
      candidacy: null, quota: null, canParticipate: { ok: true },
      canVote: { ok: false, code: 'TICKET_REQUIRED', message: 'Le vote est réservé aux détenteurs d’un billet de l’événement.' },
    }));
    render();
    expect(await screen.findByRole('link', { name: 'Acheter un billet' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Afficher mon billet à l’entrée' })).not.toBeInTheDocument();
  });
});
