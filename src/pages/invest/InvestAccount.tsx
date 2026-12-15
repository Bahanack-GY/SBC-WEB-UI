import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import BuyPartsSheet from '../../components/invest/BuyPartsSheet';
import { ACCOUNT_STATUS, day, money, parts, refundLabel } from '../../components/invest/format';
import { Badge, card, Failed, InvestPage, Line, Loading, primaryBtn } from '../../components/invest/ui';
import { useInvestAccount, useInvestSummary } from '../../hooks/useInvest';
import { sectionRise, sequence } from '../../utils/motion';
import { cn } from '../../lib/utils';
import type { InvestAccountPage, InvestCloseRefund, InvestHistoryRow } from '../../types/invest';

/** What one part received at each sharing, oldest first: a bar and its figure. */
function History({ rows }: { rows: InvestHistoryRow[] }) {
  const top = Math.max(...rows.map((r) => r.perPart), 0.01);
  return (
    <motion.section variants={sectionRise} className={cn(card, 'flex flex-col gap-3')} aria-labelledby="invest-history">
      <h2 id="invest-history" className="font-bold text-ink">Revenus par part, à chaque partage</h2>
      {rows.length === 0 ? <p className="text-sm text-ink-2">Aucun revenu n’a encore été partagé pour ce compte.</p> : (
        <ul className="flex flex-col gap-2.5">
          {rows.map((r) => (
            <li key={r.to} title={`Commissions du compte : ${money(r.commissions)}`} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 text-sm">
              <span className="text-ink-2">{day(r.to)}</span>
              <span className="h-2.5" aria-hidden><span className="block h-full rounded-r bg-primary" style={{ width: `${Math.max(1, (r.perPart / top) * 100)}%` }} /></span>
              <span className="font-semibold text-ink tabular-nums">{money(r.perPart)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-ink-3">Ce qui a été versé avant ne dit rien de ce qui le sera ensuite.</p>
    </motion.section>
  );
}

const whyNot = (p: InvestAccountPage): string => {
  const { account: a, mine } = p;
  if (a.status === 'paused') return 'La vente est en pause.';
  if (a.status === 'closing' || a.status === 'closed') {
    const on = a.endsAt ? ` le ${day(a.endsAt)}` : '';
    return a.endedEarly ? `SBC a fermé ce compte avant la fin prévue${on}. Il ne rapporte plus de revenus.` : `Ce compte est arrivé à sa fin${on}. Il ne rapporte plus de revenus.`;
  }
  if (a.status !== 'selling') return 'La vente de ce compte est terminée.';
  if (!p.salesOpen) return 'Les achats ne sont pas ouverts pour le moment.';
  if (mine.reservedParts > 0) return 'Vous avez déjà un achat en attente pour ce compte.';
  if (a.availableParts < 1) return 'Il n’y a plus de part disponible.';
  if (mine.canStillBuy < 1) return 'Vous avez le maximum de parts autorisé par membre.';
  return '';
};

/** Early closure: each holder gets back the price of their parts minus the revenue received. */
const refundNote = (r: InvestCloseRefund): string => {
  if (r.status === 'none') return 'Vos revenus ont déjà couvert le prix de vos parts.';
  const what = 'C’est le prix de vos parts, moins les revenus déjà reçus.';
  return r.status === 'paid' ? `${what} L’argent est sur votre solde SBC${r.paidAt ? ` depuis le ${day(r.paidAt)}` : ''}.` : `${what} Il arrivera sur votre solde SBC.`;
};

/** One account: its figures, its information sheet, what it paid so far, and the purchase. */
export default function InvestAccount() {
  const { id } = useParams();
  const q = useInvestAccount(id);
  const summary = useInvestSummary();
  const [buying, setBuying] = useState(false);
  const sheetRef = useRef<HTMLElement>(null);
  const p = q.data;
  if (!p) {
    return (
      <InvestPage title="SBC Invest" back="/invest">
        {q.isError ? <Failed error={q.error} onRetry={() => q.refetch()} /> : <Loading label="Chargement du compte" />}
      </InvestPage>
    );
  }
  const a = p.account;
  const reason = whyNot(p);
  return (
    <InvestPage title={a.name} back="/invest">
      <motion.div variants={sequence} initial="hidden" animate="show" className="flex flex-col gap-4">
        <motion.section variants={sectionRise} className={cn(card, 'flex flex-col gap-3')}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-2xl font-bold text-ink tabular-nums">{money(a.unitPrice)} <span className="text-sm font-normal text-ink-2">la part</span></p>
            <Badge {...ACCOUNT_STATUS[a.status]} />
          </div>
          {a.description && <p className="text-sm text-ink-2 whitespace-pre-line break-words">{a.description}</p>}
          <dl className="divide-y divide-border">
            <Line label="Parts du compte" value={a.totalParts.toLocaleString('fr-FR')} />
            <Line label="Déjà vendues" value={a.soldParts.toLocaleString('fr-FR')} />
            {a.status === 'selling' && <Line label="Disponibles" value={a.availableParts.toLocaleString('fr-FR')} />}
            <Line label="Maximum par membre" value={parts(a.maxPartsPerMember)} />
            <Line label="Part de SBC sur les commissions" value={`${a.sbcCutPct} %`} />
            <Line label="Durée" value={a.endedEarly ? `${a.durationMonths} mois prévus` : a.endsAt ? `${a.durationMonths} mois, jusqu’au ${day(a.endsAt)}` : `${a.durationMonths} mois`} />
          </dl>
          {reason ? (
            <p className="text-sm text-ink-2 bg-surface-2 rounded-tile px-3 py-2.5">
              {reason}{p.mine.reservedParts > 0 && <> <Link to="/invest/portefeuille?onglet=achats" className="font-semibold text-primary">Voir mes achats</Link></>}
            </p>
          ) : <button type="button" onClick={() => setBuying(true)} className={cn(primaryBtn, 'w-full')}>Acheter des parts</button>}
        </motion.section>

        {p.mine.parts > 0 && (
          <motion.section variants={sectionRise} className={card} aria-labelledby="invest-mine">
            <h2 id="invest-mine" className="font-bold text-ink mb-1">Ce que j’ai</h2>
            <dl className="divide-y divide-border">
              <Line label="Mes parts" value={parts(p.mine.parts)} strong />
              {p.mine.listedParts > 0 && <Line label="En revente" value={parts(p.mine.listedParts)} />}
              <Line label="Revenus reçus" value={money(p.mine.received)} />
              {p.mine.closeRefund && <Line label="Remboursement" value={refundLabel(p.mine.closeRefund)} />}
            </dl>
            {p.mine.closeRefund && <p className="mt-2 text-sm text-ink-2">{refundNote(p.mine.closeRefund)}</p>}
          </motion.section>
        )}

        <History rows={p.history} />

        <motion.section ref={sheetRef} variants={sectionRise} className={cn(card, 'flex flex-col gap-2 scroll-mt-24')} aria-labelledby="invest-sheet">
          <h2 id="invest-sheet" className="font-bold text-ink">Fiche d’information</h2>
          {a.infoSheet ? (
            <>
              <p className="text-xs text-ink-3">Version {a.infoSheet.version}, du {day(a.infoSheet.updatedAt)}</p>
              <p className="text-sm text-ink-2 whitespace-pre-line break-words">{a.infoSheet.text}</p>
            </>
          ) : <p className="text-sm text-ink-2">Elle n’est pas encore publiée.</p>}
        </motion.section>
      </motion.div>
      <BuyPartsSheet open={buying} page={p} summary={summary.data} onClose={() => setBuying(false)}
        onReadSheet={() => { setBuying(false); setTimeout(() => sheetRef.current?.scrollIntoView({ behavior: 'smooth' }), 250); }} />
    </InvestPage>
  );
}
