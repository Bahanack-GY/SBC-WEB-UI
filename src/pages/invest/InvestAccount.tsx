import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import BuyPartsSheet from '../../components/invest/BuyPartsSheet';
import RevenueCard from '../../components/invest/RevenueCard';
import { ACCOUNT_STATUS, day, money, parts, plural, refundLabel } from '../../components/invest/format';
import { Badge, Bar, card, Failed, Figure, InvestPage, Loading, primaryBtn } from '../../components/invest/ui';
import { useInvestAccount, useInvestSummary } from '../../hooks/useInvest';
import { sectionRise, sequence } from '../../utils/motion';
import { cn } from '../../lib/utils';
import type { InvestAccountPage, InvestCloseRefund, InvestHistoryRow } from '../../types/invest';

/** What one part received at each sharing, oldest first: a bar and its figure. */
function History({ rows }: { rows: InvestHistoryRow[] }) {
  const top = Math.max(...rows.map((r) => r.perPart), 0.01);
  return (
    <motion.section variants={sectionRise} className={cn(card, 'flex flex-col gap-3')} aria-labelledby="invest-history">
      <h2 id="invest-history" className="font-bold text-ink">Partages déjà payés, par part</h2>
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
      <p className="text-xs text-ink-2">Ce qui a été versé avant ne dit rien de ce qui le sera ensuite.</p>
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
  const sold = Math.min(100, Math.round((a.soldParts / Math.max(1, a.totalParts)) * 100));
  const buy = reason ? undefined : (
    <div className="flex items-center justify-between gap-4">
      <p className="text-sm text-ink-2"><span className="block text-lg font-bold text-ink tabular-nums leading-tight">{money(a.unitPrice)}</span>la part</p>
      <button type="button" onClick={() => setBuying(true)} className={cn(primaryBtn, 'flex-1 max-w-sm')}>Acheter des parts</button>
    </div>
  );
  return (
    <InvestPage title={a.name} back="/invest" footer={buy}>
      <motion.div variants={sequence} initial="hidden" animate="show" className="flex flex-col gap-4">
        <motion.section variants={sectionRise} className="bg-ink text-white rounded-card p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-white/75">Prix d’une part</p>
              <p className="text-4xl font-bold tabular-nums tracking-tight">{money(a.unitPrice)}</p>
            </div>
            <Badge {...ACCOUNT_STATUS[a.status]} />
          </div>
          {p.mine.parts > 0 ? (
            <dl className="grid grid-cols-2 gap-3 pt-4 border-t border-white/15">
              <Figure dark label="Mes parts" value={parts(p.mine.parts)} />
              <Figure dark label="Revenus reçus" value={money(p.mine.received)} />
              {p.mine.listedParts > 0 && <Figure dark label="En revente" value={parts(p.mine.listedParts)} />}
              {p.mine.closeRefund && <Figure dark label="Remboursement" value={refundLabel(p.mine.closeRefund)} />}
            </dl>
          ) : a.description && <p className="text-sm text-white/85 whitespace-pre-line break-words">{a.description}</p>}
          {p.mine.parts > 0 && p.mine.closeRefund && <p className="text-sm text-white/85">{refundNote(p.mine.closeRefund)}</p>}
        </motion.section>

        {reason && (
          <p className="text-sm text-ink-2 bg-surface-2 rounded-tile px-3 py-2.5">
            {reason}{p.mine.reservedParts > 0 && <> <Link to="/invest/portefeuille?onglet=achats" className="font-semibold text-primary">Voir mes achats</Link></>}
          </p>
        )}

        <motion.div variants={sectionRise}><RevenueCard title={p.mine.parts > 0 ? 'Revenus' : 'Revenus d’une part'} accountId={a._id} holder={p.mine.parts > 0} /></motion.div>

        <motion.section variants={sectionRise} className={cn(card, 'flex flex-col gap-4')} aria-labelledby="invest-facts">
          <h2 id="invest-facts" className="font-bold text-ink">Le compte</h2>
          {p.mine.parts > 0 && a.description && <p className="text-sm text-ink-2 whitespace-pre-line break-words">{a.description}</p>}
          <div>
            <Bar pct={sold} label="Parts vendues" />
            <p className="mt-1.5 text-xs text-ink-2">{plural(a.soldParts, 'part vendue', 'parts vendues')} sur {a.totalParts.toLocaleString('fr-FR')}{a.status === 'selling' && ` · ${plural(a.availableParts, 'disponible', 'disponibles')}`}</p>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <Figure label="Maximum par membre" value={parts(a.maxPartsPerMember)} />
            <Figure label="Commissions gardées par SBC" value={`${a.sbcCutPct} %`} />
            <Figure label="Durée" value={a.endedEarly ? `${a.durationMonths} mois prévus` : `${a.durationMonths} mois`} />
            {a.endsAt && <Figure label={a.endedEarly ? 'Fermé le' : 'Fin des revenus'} value={day(a.endsAt)} />}
          </dl>
        </motion.section>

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
