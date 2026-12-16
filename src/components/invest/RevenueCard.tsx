import { lazy, Suspense, useId, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowDownRight01Icon, ArrowUpRight01Icon } from '@hugeicons/core-free-icons';
import Skeleton from '../common/Skeleton';
import { useInvestRevenue } from '../../hooks/useInvest';
import { cn } from '../../lib/utils';
import type { InvestRevenuePeriod } from '../../types/invest';
import { money } from './format';
import { PERIODS, stepLabel } from './revenue';
import { card, Failed } from './ui';

const RevenueChart = lazy(() => import('./RevenueChart'));

const seg = (on: boolean) => cn('h-9 min-w-0 px-2.5 rounded-tile text-[13px] font-semibold', on ? 'bg-surface text-primary border border-border' : 'text-ink-2 border border-transparent');

/**
 * Revenue over the period the member picks. Without `accountId`: all their parts. With it: one
 * part of that account, or their own parts in it (`holder`).
 */
export default function RevenueCard({ title, accountId, holder = true }: { title: string; accountId?: string; holder?: boolean }) {
  const id = useId();
  const [period, setPeriod] = useState<InvestRevenuePeriod>('3m');
  const [running, setRunning] = useState(true);
  const [mine, setMine] = useState(holder);
  const own = !accountId || (holder && mine);
  const q = useInvestRevenue(own, accountId, period);
  const d = q.data;
  const p = PERIODS.find((x) => x.key === period)!;
  // A member is paid whole francs; what one part brings in keeps its decimals.
  const show = (n: number) => money(own ? Math.floor(n) : n);
  const change = d && d.previous ? Math.round(((d.total - d.previous) / d.previous) * 100) : null;
  const empty = !!d && d.total === 0;
  const stepName = d?.step === 'month' ? 'Par mois' : d?.step === 'day' ? 'Par jour' : 'Par semaine';
  return (
    <section className={cn(card, 'flex flex-col gap-3')} aria-labelledby={id}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={id} className="text-sm font-semibold text-ink-2">{title}</h2>
          {d ? <p className="text-2xl font-bold text-ink tabular-nums" data-testid="revenue-total">{show(d.total)}</p> : <Skeleton height="h-8" width="w-28" />}
          <p className="text-xs text-ink-2">{p.long}</p>
        </div>
        {change !== null && (
          <p className="flex flex-col items-end gap-0.5 text-right">
            <span className={cn('inline-flex items-center gap-1 rounded-pill px-2 py-1 text-xs font-bold tabular-nums', change >= 0 ? 'bg-success-soft text-success' : 'bg-surface-2 text-ink-2')}>
              <HugeiconsIcon icon={change >= 0 ? ArrowUpRight01Icon : ArrowDownRight01Icon} size={14} aria-hidden="true" />
              {change >= 0 ? '+' : '−'}{Math.abs(change).toLocaleString('fr-FR')} %
            </span>
            <span className="text-[11px] text-ink-2">par rapport {p.before}</span>
          </p>
        )}
      </div>

      {accountId && holder && (
        <div className="grid grid-cols-2 gap-1 bg-surface-2 rounded-card p-1" role="group" aria-label="Parts comptées">
          <button type="button" aria-pressed={mine} className={seg(mine)} onClick={() => setMine(true)}>Mes parts</button>
          <button type="button" aria-pressed={!mine} className={seg(!mine)} onClick={() => setMine(false)}>Une part</button>
        </div>
      )}

      {q.isError && !d ? <Failed error={q.error} onRetry={() => q.refetch()} /> : (
        <div className={cn('relative h-52 transition-opacity', q.isPlaceholderData && 'opacity-50')} role="img" aria-label={d ? `${title}, ${p.long.toLowerCase()} : ${show(d.total)}` : title}>
          {d && <Suspense fallback={<Skeleton height="h-52" rounded="rounded-tile" />}><RevenueChart data={d} running={running} /></Suspense>}
          {!d && <Skeleton height="h-52" rounded="rounded-tile" />}
          {empty && <p className="absolute inset-0 grid place-items-center text-sm text-ink-2 text-center px-10 pb-6"><span className="bg-surface px-2 py-1">Aucun revenu sur cette période.</span></p>}
        </div>
      )}

      <div className="grid grid-cols-5 gap-1 bg-surface-2 rounded-card p-1" role="group" aria-label="Période">
        {PERIODS.map((x) => <button key={x.key} type="button" aria-pressed={x.key === period} aria-label={x.long} className={seg(x.key === period)} onClick={() => setPeriod(x.key)}>{x.label}</button>)}
      </div>

      {d && !empty && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <button type="button" aria-pressed={running} onClick={() => setRunning(true)} className={cn('min-h-9 font-semibold', running ? 'text-primary' : 'text-ink-2')}>Cumul</button>
          <button type="button" aria-pressed={!running} onClick={() => setRunning(false)} className={cn('min-h-9 font-semibold', running ? 'text-ink-2' : 'text-primary')}>{stepName}</button>
          <details className="w-full text-sm">
            <summary className="cursor-pointer text-ink-2 py-1">Voir les chiffres</summary>
            <ul className="divide-y divide-border">
              {d.points.filter((x) => x.amount > 0).reverse().map((x) => (
                <li key={x.at} className="flex justify-between gap-3 py-1.5"><span className="text-ink-2">{stepLabel(d, x.at)}</span><span className="font-semibold text-ink tabular-nums">{money(x.amount)}</span></li>
              ))}
            </ul>
          </details>
        </div>
      )}

      {own && d && d.waiting >= 1 && (
        <p className="text-sm text-ink bg-accent-soft rounded-tile px-3 py-2">
          Environ <strong className="tabular-nums">{money(Math.floor(d.waiting))}</strong> attendent le prochain partage. Ils seront versés si SBC confirme les commissions.
        </p>
      )}
      <p className="text-xs text-ink-2">
        {own ? 'Chaque commission compte le jour où elle arrive, pour les parts que vous aviez ce jour-là.'
          : 'Vos parts rapportent à partir de votre achat : les revenus déjà arrivés restent aux membres qui en avaient à ce moment-là. Le passé ne garantit rien pour la suite.'}
      </p>
    </section>
  );
}
