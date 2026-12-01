import { describe, expect, it, vi, beforeAll } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { createHash, webcrypto } from 'node:crypto';
import { renderPage } from '../../test/api';
import TournamentBracket, { type Bracket, type Match } from './TournamentBracket';

const SEED = 'ab'.repeat(32);
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const side = (n: number, name: string) => ({ candidateId: `c${n}`, number: n, displayName: name });
const match = (over: Partial<Match>): Match => ({
  _id: 'm', round: 1, slot: 0, third: false, roundName: 'Quarts de finale', a: null, b: null, status: 'WAITING',
  winnerCandidateId: null, duel: null, score: null, ...over,
});
const bracket = (matches: Match[], over: Partial<Bracket> = {}): Bracket => ({
  challengeId: 't1', status: 'ACTIVE', size: 8, rounds: 3,
  options: { paidVotesInDuels: false, thirdPlaceMatch: true, duelMinutes: 5 },
  draw: { seedCommitment: sha(SEED), committedAt: '2026-12-01T10:00:00Z', drawnAt: '2026-12-01T12:00:00Z', seed: SEED, order: [{ candidateId: 'c3', number: 3 }, { candidateId: 'c1', number: 1 }], method: 'Fisher–Yates' },
  finishedAt: null, matches, ...over,
});

const BYE = match({ _id: 'm0', slot: 0, a: side(3, 'Awa'), status: 'BYE', winnerCandidateId: 'c3' });
const LIVE = match({
  _id: 'm1', slot: 1, a: side(1, 'Bello'), b: side(2, 'Chris'), status: 'LIVE',
  duel: { _id: 'd1', slug: 'meilleur-chanteur-quart-de-finale-2', status: 'VOTING_OPEN', votingClosesAt: new Date(Date.now() + 120_000).toISOString() },
  score: { aVotes: 4, bVotes: 7 },
});
const DONE = match({
  _id: 'm2', slot: 2, a: side(4, 'Dan'), b: side(5, 'Eve'), status: 'DONE', winnerCandidateId: 'c5',
  duel: { _id: 'd2', slug: 'quart-3', status: 'COMPLETED', votingClosesAt: null }, score: { a: 2000, b: 5000, aVotes: 2, bVotes: 5 },
});
const READY = match({ _id: 'm3', slot: 3, a: side(6, 'Fala'), b: side(7, 'Gus'), status: 'READY' });
const FINAL = match({ _id: 'f', round: 3, slot: 0, roundName: 'Finale' });

describe('tournament bracket', () => {
  beforeAll(() => { if (!globalThis.crypto?.subtle) vi.stubGlobal('crypto', webcrypto); });

  it('shows each round, the live duel to vote in, the decided winner and the exempted player', async () => {
    renderPage(<TournamentBracket bracket={bracket([BYE, LIVE, DONE, READY, FINAL])} eventSlug="rencontre" />);
    expect(screen.getByRole('region', { name: 'Quarts de finale' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Finale' })).toBeInTheDocument();
    expect(screen.getByText('● Votes ouverts')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voter →' })).toHaveAttribute('href', '/events/rencontre/defis/meilleur-chanteur-quart-de-finale-2');
    expect(screen.getByTestId('match-1-2')).toHaveTextContent('Eve✓');
    expect(screen.getByTestId('match-1-0')).toHaveTextContent('Exempt');
    expect(screen.getByText(/Fin du vote dans/)).toBeInTheDocument();
    // no organiser controls on the public view
    expect(screen.queryByRole('button', { name: 'Ouvrir le duel' })).not.toBeInTheDocument();
  });

  it('the draw proof is checked in the browser', async () => {
    renderPage(<TournamentBracket bracket={bracket([BYE])} />);
    fireEvent.click(screen.getByText('Tirage au sort : la preuve'));
    expect(await screen.findByText('sha256(graine) = empreinte ✓')).toBeInTheDocument();
    expect(screen.getByText(/n°3, n°1/)).toBeInTheDocument();
  });

  it('before the draw: the promise of a draw and the commitment only', () => {
    renderPage(<TournamentBracket bracket={bracket([], { size: null, rounds: 0, draw: { ...bracket([]).draw, seed: null, drawnAt: null, order: [] } })} />);
    expect(screen.getByText(/tiré au sort une fois les inscriptions closes/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Tirage au sort : la preuve'));
    expect(screen.getByText('La graine sera publiée au moment du tirage.')).toBeInTheDocument();
  });

  it('the organiser opens a ready duel with its length and closes a live one', () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    renderPage(<TournamentBracket bracket={bracket([LIVE, READY])} eventSlug="rencontre"
      manage={{ canLive: true, busyId: null, onOpen, onClose, duelEditorPath: (id) => `/x/${id}`, onLeave: vi.fn() }} />);
    fireEvent.change(screen.getByLabelText('Durée du duel en minutes'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le duel' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ _id: 'm3' }), 8);
    fireEvent.click(screen.getByRole('button', { name: 'Clôturer maintenant' }));
    expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ _id: 'm1' }));
  });
});
