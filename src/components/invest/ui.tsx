import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { MinusSignIcon, PlusSignIcon } from '@hugeicons/core-free-icons';
import BackButton from '../common/BackButton';
import Skeleton from '../common/Skeleton';
import { cn } from '../../lib/utils';

export const card = 'bg-surface border border-border rounded-card p-4';
export const primaryBtn = 'h-12 px-5 rounded-pill bg-primary hover:bg-primary-hover text-white font-semibold disabled:opacity-60 inline-flex items-center justify-center text-center';
export const softBtn = 'h-11 px-4 rounded-pill bg-surface border border-border text-ink text-sm font-semibold disabled:opacity-60 inline-flex items-center justify-center text-center';

export function InvestPage({ title, children, back }: { title: string; children: ReactNode; back?: string }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-bg">
      <div className="px-4 pt-3 pb-2 flex items-center gap-3 max-w-2xl mx-auto">
        <BackButton onClick={() => (back ? navigate(back) : navigate(-1))} />
        <h1 className="text-xl font-bold text-ink min-w-0 break-words">{title}</h1>
      </div>
      <div className="px-4 pb-10 max-w-2xl mx-auto">{children}</div>
    </div>
  );
}

export const Badge = ({ label, tone }: { label: string; tone: string }) => (
  <span className={cn('shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-semibold', tone)}>{label}</span>
);

export const Loading = ({ label }: { label: string }) => (
  <div className="flex flex-col gap-4" aria-busy="true" aria-label={label}>
    <Skeleton height="h-36" rounded="rounded-card" />
    <Skeleton height="h-28" rounded="rounded-card" />
    <Skeleton height="h-28" rounded="rounded-card" />
  </div>
);

export const Failed = ({ error, onRetry }: { error: unknown; onRetry: () => void }) => (
  <div className="bg-danger-soft text-danger rounded-card p-4 flex flex-col gap-3" role="alert">
    <p className="text-sm">{(error as Error)?.message || 'Chargement impossible.'}</p>
    <button type="button" onClick={onRetry} className="self-start bg-surface text-ink font-semibold text-sm rounded-pill px-4 py-2 border border-border">Réessayer</button>
  </div>
);

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className={cn(card, 'text-sm text-ink-2 text-center py-8')}>{children}</div>
);

export const ErrorNote = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="text-sm text-danger bg-danger-soft rounded-tile px-3 py-2">{children}</p>
);

export const Line = ({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-4 py-1.5">
    <dt className="text-sm text-ink-2">{label}</dt>
    <dd className={cn('text-sm text-right tabular-nums', strong ? 'font-bold text-ink' : 'font-medium text-ink')}>{value}</dd>
  </div>
);

export const MoreButton = ({ q }: { q: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown } }) =>
  q.hasNextPage ? (
    <button type="button" onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage} className={cn(softBtn, 'self-center')}>
      {q.isFetchingNextPage ? 'Chargement…' : 'Voir plus'}
    </button>
  ) : null;

/** A number of parts, from 1 to `max`. */
export function PartsPicker({ id, value, max, onChange, disabled }: { id: string; value: number; max: number; onChange: (n: number) => void; disabled?: boolean }) {
  const set = (n: number) => onChange(Math.max(1, Math.min(max, n)));
  const btn = 'size-12 grid place-items-center rounded-tile border border-border bg-surface text-ink disabled:opacity-40';
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-ink">Nombre de parts</label>
      <div className="mt-2 flex items-center gap-3">
        <button type="button" aria-label="Une part de moins" className={btn} disabled={disabled || value <= 1} onClick={() => set(value - 1)}>
          <HugeiconsIcon icon={MinusSignIcon} size={18} />
        </button>
        <input id={id} inputMode="numeric" value={value} disabled={disabled}
          onChange={(e) => set(Number(e.target.value.replace(/\D/g, '')) || 1)}
          className="w-20 h-12 text-center text-lg font-bold text-ink border border-border rounded-tile bg-surface tabular-nums" />
        <button type="button" aria-label="Une part de plus" className={btn} disabled={disabled || value >= max} onClick={() => set(value + 1)}>
          <HugeiconsIcon icon={PlusSignIcon} size={18} />
        </button>
        <span className="text-xs text-ink-3">maximum {max.toLocaleString('fr-FR')}</span>
      </div>
    </div>
  );
}
