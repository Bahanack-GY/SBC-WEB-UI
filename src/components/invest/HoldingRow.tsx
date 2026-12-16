import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import type { InvestHolding } from '../../types/invest';
import { ACCOUNT_STATUS, day, money, parts, refundLabel } from './format';
import { Badge, Bar, card, Figure, Monogram } from './ui';

/** One position: what it cost, what it brought in, and how much of the price that already is. */
export default function HoldingRow({ h, full }: { h: InvestHolding; full?: boolean }) {
  const back = h.invested > 0 ? (h.received / h.invested) * 100 : 0;
  const name = h.accountName ?? 'Compte SBC Invest';
  const pct = back.toLocaleString('fr-FR', { maximumFractionDigits: back < 10 ? 1 : 0 });
  return (
    <Link to={`/invest/comptes/${h.accountId}`} className={cn(card, 'flex flex-col gap-3 hover:border-primary transition-colors')}>
      <div className="flex items-center gap-3">
        <Monogram name={name} />
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-ink break-words leading-snug">{name}</h3>
          <p className="text-xs text-ink-2">{parts(h.parts)}{h.sharePct !== null && h.parts ? ` · ${h.sharePct.toLocaleString('fr-FR')} % du compte` : ''}</p>
        </div>
        <div className="text-right shrink-0">
          <p className={cn('font-bold tabular-nums', h.received > 0 ? 'text-success' : 'text-ink')}>{h.received > 0 ? '+' : ''}{money(h.received)}</p>
          <p className="text-xs text-ink-2">revenus reçus</p>
        </div>
      </div>
      {full && (
        <>
          <dl className="grid grid-cols-2 gap-3">
            <Figure label="Investi" value={money(h.invested)} />
            {h.endsAt && <Figure label="Fin du compte" value={day(h.endsAt)} />}
            {h.reservedParts > 0 && <Figure label="En attente de paiement" value={parts(h.reservedParts)} />}
            {h.listedParts > 0 && <Figure label="En revente" value={parts(h.listedParts)} />}
            {h.closeRefund && <Figure label="Remboursement" value={refundLabel(h.closeRefund)} />}
          </dl>
          {h.status && h.status !== 'selling' && <div className="flex"><Badge {...ACCOUNT_STATUS[h.status]} /></div>}
        </>
      )}
      {h.invested > 0 && h.parts > 0 && !h.closeRefund && (
        <div>
          <Bar pct={Math.min(100, back)} label="Part du prix déjà reçue en revenus" />
          <p className="mt-1.5 text-xs text-ink-2">{h.received > 0 ? `${pct} % du prix payé déjà reçus en revenus` : 'Pas encore de revenu'}</p>
        </div>
      )}
    </Link>
  );
}
