import { useParams } from 'react-router-dom';
import { day, period, money, parts, plural, statementTitle } from '../../components/invest/format';
import { card, Failed, InvestPage, Line, Loading } from '../../components/invest/ui';
import { useInvestStatement } from '../../hooks/useInvest';

/** One statement: how the member's revenue was worked out, from the account's commissions. */
export default function InvestStatement() {
  const { id } = useParams();
  const q = useInvestStatement(id);
  const s = q.data;
  return (
    <InvestPage title="Relevé" back="/invest/portefeuille?onglet=releves">
      {!s ? (q.isError ? <Failed error={q.error} onRetry={() => q.refetch()} /> : <Loading label="Chargement du relevé" />) : (
        <div className="flex flex-col gap-4">
          <section className="bg-ink text-white rounded-card p-5">
            <p className="text-sm text-white/80">{statementTitle(s)} · {s.accountName}</p>
            <p className="text-4xl font-bold tabular-nums tracking-tight">{money(s.mine.amount)}</p>
            <p className="text-sm text-white/80 mt-1">{s.paidAt ? `Versés le ${day(s.paidAt)}` : 'Versement en cours'} dans votre portefeuille Invest</p>
          </section>
          <section className={card} aria-labelledby="st-account">
            <h2 id="st-account" className="font-bold text-ink mb-1">Le compte</h2>
            <p className="text-xs text-ink-3">Commissions arrivées {period(s.from, s.to)}</p>
            <dl className="divide-y divide-border">
              <Line label={`Commissions (${s.account.commissionCount.toLocaleString('fr-FR')})`} value={money(s.account.commissions)} />
              {s.account.reversals > 0 && <Line label="Commissions reprises" value={`− ${money(s.account.reversals)}`} />}
              <Line label={`Part de SBC (${s.account.sbcCutPct} %)`} value={`− ${money(s.account.sbcCut)}`} />
              <Line label="Nombre total de parts" value={s.account.totalParts.toLocaleString('fr-FR')} />
              <Line label="Revenu par part" value={money(s.account.perPart)} strong />
              {s.account.filleuls && <Line label="Filleuls du compte" value={`${plural(s.account.filleuls.signups, 'inscrit', 'inscrits')}, ${plural(s.account.filleuls.activated, 'activé', 'activés')}`} />}
            </dl>
          </section>
          <section className={card} aria-labelledby="st-mine">
            <h2 id="st-mine" className="font-bold text-ink mb-1">Pour moi</h2>
            <dl className="divide-y divide-border">
              <Line label="Mes parts" value={parts(s.mine.parts)} />
              {s.mine.carriedIn > 0 && <Line label="Reste du partage précédent" value={`+ ${money(s.mine.carriedIn)}`} />}
              {s.mine.carriedOut > 0 && <Line label="Reste gardé pour le prochain" value={`− ${money(s.mine.carriedOut)}`} />}
              <Line label="Versé" value={money(s.mine.amount)} strong />
            </dl>
            <p className="text-xs text-ink-3 mt-2">Vos parts comptent à partir de leur achat : une commission arrivée avant n’est pas partagée avec elles. Seuls les francs entiers sont versés, le reste est gardé pour la fois suivante.</p>
          </section>
        </div>
      )}
    </InvestPage>
  );
}
