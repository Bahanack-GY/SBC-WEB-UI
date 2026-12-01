import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TONE_CLASS } from '../../lib/eventStatus';
import { MATCH_STATUS, countdown } from '../../lib/animation';
import { cn } from '../../lib/utils';

/**
 * A KNOCKOUT tournament's bracket (event-service `GET …/bracket`): one block per
 * round, each duel with its two candidates, its state and, when votes are shown,
 * the score. Public (members vote by opening the duel) or for the organiser
 * (open a duel, close it now, decide it).
 */

export type Side = { candidateId: string; number?: number; displayName: string; photoFileId?: string } | null;
export type Match = {
    _id: string; round: number; slot: number; third: boolean; roundName: string; a: Side; b: Side; status: string;
    winnerCandidateId: string | null;
    duel: { _id: string; slug: string; status: string; votingClosesAt: string | null } | null;
    score: { a?: number; b?: number; aVotes?: number; bVotes?: number } | null;
};
export type Bracket = {
    challengeId: string; status: string; size: number | null; rounds: number;
    options: { paidVotesInDuels: boolean; thirdPlaceMatch: boolean; duelMinutes: number };
    draw: {
        seedCommitment: string | null; committedAt: string | null; drawnAt: string | null; seed: string | null;
        order: { candidateId: string; number?: number }[]; method: string;
    };
    finishedAt: string | null;
    matches: Match[];
};

export type ManageProps = {
    canLive: boolean;
    busyId: string | null;
    onOpen: (m: Match, minutes: number) => void;
    onClose: (m: Match) => void;
    duelEditorPath: (duelId: string) => string;
    onLeave: (path: string) => void;
};

const sha256Hex = async (text: string) => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
};

function DrawProof({ draw }: { draw: Bracket['draw'] }) {
    const [check, setCheck] = useState<'ok' | 'bad' | null>(null);
    useEffect(() => {
        let stop = false;
        if (draw.seed && draw.seedCommitment && globalThis.crypto?.subtle) {
            sha256Hex(draw.seed).then((h) => { if (!stop) setCheck(h === draw.seedCommitment ? 'ok' : 'bad'); }, () => undefined);
        }
        return () => { stop = true; };
    }, [draw.seed, draw.seedCommitment]);
    if (!draw.seedCommitment) return null;
    return (
        <details className="bg-surface border border-border rounded-card p-3 text-xs text-ink-2">
            <summary className="cursor-pointer font-semibold text-ink">Tirage au sort : la preuve</summary>
            <div className="mt-2 flex flex-col gap-1.5 break-all">
                <p>L’empreinte de la graine a été fixée avant les inscriptions ; la graine est publiée au tirage. Personne ne peut refaire le tirage.</p>
                <p><span className="font-medium text-ink">Empreinte :</span> {draw.seedCommitment}</p>
                {draw.seed ? (
                    <>
                        <p><span className="font-medium text-ink">Graine :</span> {draw.seed}</p>
                        {check && <p className={check === 'ok' ? 'text-success font-semibold' : 'text-danger font-semibold'}>{check === 'ok' ? 'sha256(graine) = empreinte ✓' : 'sha256(graine) ≠ empreinte ✗'}</p>}
                        <p><span className="font-medium text-ink">Ordre tiré :</span> {draw.order.map((o) => `n°${o.number}`).join(', ')}</p>
                        <p>{draw.method}</p>
                    </>
                ) : <p>La graine sera publiée au moment du tirage.</p>}
            </div>
        </details>
    );
}

function Row({ side, votes, won, empty }: { side: Side; votes?: number; won: boolean; empty: string }) {
    return (
        <div className={cn('flex items-center justify-between gap-2 py-1.5', won ? 'font-bold text-ink' : 'text-ink-2')}>
            <span className="truncate min-w-0">
                {side ? <>{side.number ? <span className="text-ink-3 font-normal mr-1">n°{side.number}</span> : null}{side.displayName}{won && <span className="text-success ml-1">✓</span>}</> : <span className="italic text-ink-3">{empty}</span>}
            </span>
            {votes !== undefined && side && <span className="tabular-nums text-sm">{votes}</span>}
        </div>
    );
}

function MatchCard({ m, eventSlug, manage, duelMinutes }: { m: Match; eventSlug?: string; manage?: ManageProps; duelMinutes: number }) {
    const [minutes, setMinutes] = useState(String(duelMinutes));
    const live = m.duel?.status === 'VOTING_OPEN';
    const st = MATCH_STATUS[m.status] ?? MATCH_STATUS.WAITING;
    const label = live ? '● Votes ouverts' : m.status === 'LIVE' ? 'Décision en cours' : st.label;
    const tone = live ? 'success' : st.tone;
    const won = (s: Side) => Boolean(s && m.winnerCandidateId && String(s.candidateId) === String(m.winnerCandidateId));
    const busy = manage?.busyId === m._id;
    const left = live && m.duel?.votingClosesAt ? countdown(m.duel.votingClosesAt) : '';
    return (
        <div className={cn('bg-surface border rounded-card p-3 flex flex-col gap-1', live ? 'border-success' : 'border-border')} data-testid={`match-${m.round}-${m.third ? 't' : m.slot}`}>
            <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-ink-3">{m.third ? 'Petite finale' : `${m.roundName}${m.roundName === 'Finale' ? '' : ` · duel ${m.slot + 1}`}`}</span>
                <span className={cn('text-[11px] font-semibold rounded-pill px-2 py-0.5', TONE_CLASS[tone])}>{label}</span>
            </div>
            <div className="divide-y divide-border">
                <Row side={m.a} votes={m.score?.aVotes} won={won(m.a)} empty="À déterminer" />
                <Row side={m.b} votes={m.score?.bVotes} won={won(m.b)} empty={m.status === 'BYE' ? 'Exempt' : 'À déterminer'} />
            </div>
            {left && <p className="text-[11px] text-accent font-semibold">Fin du vote dans {left}</p>}
            <div className="flex flex-wrap items-center gap-2 pt-1">
                {m.duel && eventSlug && (
                    <Link to={`/events/${encodeURIComponent(eventSlug)}/defis/${encodeURIComponent(m.duel.slug)}`} className={cn('text-xs font-semibold', live ? 'rounded-pill bg-primary px-3 py-1.5 text-white' : 'text-primary')}>
                        {live ? 'Voter →' : 'Voir le duel →'}
                    </Link>
                )}
                {manage?.canLive && m.status === 'READY' && (
                    <>
                        <label className="text-[11px] text-ink-2 flex items-center gap-1">
                            Durée
                            <input type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-14 bg-surface border border-border rounded-tile px-1.5 py-1 text-xs" aria-label="Durée du duel en minutes" />
                            min
                        </label>
                        <button disabled={busy} onClick={() => manage.onOpen(m, Math.max(1, Math.min(240, Number(minutes) || duelMinutes)))} className="rounded-pill bg-primary px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
                            Ouvrir le duel
                        </button>
                    </>
                )}
                {manage?.canLive && live && (
                    <button disabled={busy} onClick={() => manage.onClose(m)} className="rounded-pill border border-border px-3 py-1.5 text-xs font-semibold text-ink disabled:opacity-60">Clôturer maintenant</button>
                )}
                {manage && m.status === 'LIVE' && !live && m.duel && (
                    <button onClick={() => manage.onLeave(manage.duelEditorPath(m.duel!._id))} className="text-xs font-semibold text-primary">Décider ce duel →</button>
                )}
            </div>
        </div>
    );
}

export default function TournamentBracket({ bracket, eventSlug, manage }: { bracket: Bracket; eventSlug?: string; manage?: ManageProps }) {
    if (!bracket.size) {
        return (
            <div className="flex flex-col gap-3">
                <p className="bg-surface border border-border rounded-card p-3 text-sm text-ink-2">
                    Le tableau sera tiré au sort une fois les inscriptions closes : chaque candidat connaîtra alors son premier adversaire.
                </p>
                <DrawProof draw={bracket.draw} />
            </div>
        );
    }
    const blocks: { key: string; title: string; matches: Match[] }[] = [];
    for (let r = 1; r <= bracket.rounds; r++) {
        const ms = bracket.matches.filter((m) => m.round === r && !m.third);
        if (ms.length) blocks.push({ key: `r${r}`, title: ms[0].roundName, matches: ms });
    }
    const third = bracket.matches.filter((m) => m.third);
    if (third.length) blocks.push({ key: 'third', title: 'Petite finale', matches: third });
    return (
        <div className="flex flex-col gap-4">
            {blocks.map((b) => (
                <section key={b.key} className="flex flex-col gap-2" aria-label={b.title}>
                    <h3 className="text-sm font-bold text-ink">{b.title}</h3>
                    <div className="grid gap-2 sm:grid-cols-2">
                        {b.matches.map((m) => <MatchCard key={m._id} m={m} eventSlug={eventSlug} manage={manage} duelMinutes={bracket.options.duelMinutes} />)}
                    </div>
                </section>
            ))}
            <DrawProof draw={bracket.draw} />
        </div>
    );
}
