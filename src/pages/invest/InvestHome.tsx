import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Exchange01Icon, Invoice01Icon, MoneySendSquareIcon, PieChartIcon, PlusSignIcon } from '@hugeicons/core-free-icons';
import HoldingRow from '../../components/invest/HoldingRow';
import RevenueCard from '../../components/invest/RevenueCard';
import { useInvestAccounts, useInvestHoldings, useInvestSummary } from '../../hooks/useInvest';
import { ACCOUNT_STATUS, money, plural } from '../../components/invest/format';
import { Badge, Bar, card, Empty, Failed, Figure, InvestPage, Loading, Monogram, Spark } from '../../components/invest/ui';
import { listContainer, listItem, sectionRise, sequence } from '../../utils/motion';
import { cn } from '../../lib/utils';
import type { InvestAccount } from '../../types/invest';

function AccountCard({ a }: { a: InvestAccount }) {
  const sold = Math.min(100, Math.round((a.soldParts / Math.max(1, a.totalParts)) * 100));
  return (
    <motion.li variants={listItem}>
      <Link to={`/invest/comptes/${a._id}`} className={cn(card, 'flex flex-col gap-3 hover:border-primary transition-colors')}>
        <div className="flex items-center gap-3">
          <Monogram name={a.name} />
          <div className="min-w-0 flex-1">
            <h3 className="font-bold text-ink break-words leading-snug">{a.name}</h3>
            <p className="text-sm text-ink-2"><span className="font-semibold text-ink tabular-nums">{money(a.unitPrice)}</span> la part</p>
          </div>
          {a.trend && <Spark points={a.trend.points} />}
        </div>
        {a.description && <p className="text-sm text-ink-2 line-clamp-2">{a.description}</p>}
        <div>
          <Bar pct={sold} label="Parts vendues" />
          <p className="mt-1.5 text-xs text-ink-2">
            {plural(a.soldParts, 'part vendue', 'parts vendues')} sur {a.totalParts.toLocaleString('fr-FR')}
            {a.status === 'selling' && ` · ${a.availableParts > 0 ? plural(a.availableParts, 'disponible', 'disponibles') : 'plus de part disponible'}`}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-ink-2 min-w-0">
            {a.trend && a.trend.last30 > 0 ? <><span className="font-semibold text-success tabular-nums">+{money(a.trend.last30)}</span> par part en 30 jours</> : 'Pas de revenu ces 30 derniers jours'}
          </p>
          {a.status !== 'selling' && <Badge {...ACCOUNT_STATUS[a.status]} />}
        </div>
      </Link>
    </motion.li>
  );
}

const action = 'flex flex-col items-center gap-1.5 text-xs font-semibold text-white text-center';
const disc = 'size-12 grid place-items-center rounded-pill bg-white/10';

const HowItWorks = () => (
  <>
    <ol className="list-decimal pl-5 text-sm text-ink-2 flex flex-col gap-1.5">
      <li>SBC crée un compte et le partage en parts. Vous en achetez une ou plusieurs.</li>
      <li>Ce compte parraine des membres. Ses commissions, moins la part de SBC, sont partagées entre toutes les parts.</li>
      <li>Vos parts rapportent à partir de votre achat. Ce que le compte a gagné avant ne compte pas pour vous.</li>
      <li>Vos revenus arrivent dans votre portefeuille Invest, puis sur votre solde SBC quand vous le décidez.</li>
    </ol>
  </>
);

/** SBC Invest: the member's figures, how their revenue moves, and the accounts whose parts are sold. */
export default function InvestHome() {
  const summary = useInvestSummary();
  const list = useInvestAccounts();
  const s = summary.data;
  const investor = !!s && (s.totals.parts > 0 || s.totals.received > 0);
  const holdings = useInvestHoldings(!!s && s.totals.parts > 0);
  const mine = (holdings.data ?? []).filter((h) => h.parts > 0 && h.status !== 'closed');
  return (
    <InvestPage title="SBC Invest">
      <motion.div variants={sequence} initial="hidden" animate="show" className="flex flex-col gap-4">
        {s ? (
          <motion.section variants={sectionRise} className="bg-ink text-white rounded-card p-5" aria-label="Mon portefeuille Invest">
            <p className="text-sm text-white/75">Portefeuille Invest</p>
            <p className="text-4xl font-bold tabular-nums tracking-tight" data-testid="invest-wallet">{money(s.wallet)}</p>
            <dl className="grid grid-cols-3 gap-3 mt-4">
              <Figure dark label="Investi" value={money(s.totals.invested)} />
              <Figure dark label="Revenus reçus" value={money(s.totals.received)} />
              <Figure dark label="Mes parts" value={s.totals.parts.toLocaleString('fr-FR')} />
            </dl>
            <nav className="grid grid-cols-4 gap-2 mt-5 pt-5 border-t border-white/15" aria-label="SBC Invest">
              <a href="#comptes" className={action}><span className={cn(disc, 'bg-primary')}><HugeiconsIcon icon={PlusSignIcon} size={20} aria-hidden="true" /></span>Acheter</a>
              <Link to="/invest/portefeuille?action=transfert" className={action}><span className={disc}><HugeiconsIcon icon={MoneySendSquareIcon} size={20} aria-hidden="true" /></span>Transférer</Link>
              <Link to="/invest/portefeuille" className={action}><span className={disc}><HugeiconsIcon icon={PieChartIcon} size={20} aria-hidden="true" /></span>Mes parts</Link>
              {s.open.resale
                ? <Link to="/invest/revente" className={action}><span className={disc}><HugeiconsIcon icon={Exchange01Icon} size={20} aria-hidden="true" /></span>Revente</Link>
                : <Link to="/invest/portefeuille?onglet=releves" className={action}><span className={disc}><HugeiconsIcon icon={Invoice01Icon} size={20} aria-hidden="true" /></span>Relevés</Link>}
            </nav>
          </motion.section>
        ) : summary.isError ? <Failed error={summary.error} onRetry={() => summary.refetch()} /> : null}

        {investor && <motion.div variants={sectionRise}><RevenueCard title="Mes revenus" /></motion.div>}

        {mine.length > 0 && (
          <section className="flex flex-col gap-3" aria-labelledby="invest-positions">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="invest-positions" className="text-lg font-bold text-ink">Mes placements</h2>
              <Link to="/invest/portefeuille" className="text-sm font-semibold text-primary py-1">Tout voir</Link>
            </div>
            <ul className="flex flex-col gap-3">{mine.slice(0, 3).map((h) => <li key={h.accountId}><HoldingRow h={h} /></li>)}</ul>
          </section>
        )}

        {s && !investor && (
          <motion.section variants={sectionRise} className={cn(card, 'flex flex-col gap-2')} aria-labelledby="invest-how">
            <h2 id="invest-how" className="font-bold text-ink">Comment ça marche ?</h2>
            <HowItWorks />
          </motion.section>
        )}

        <section id="comptes" className="flex flex-col gap-3 scroll-mt-20" aria-labelledby="invest-accounts">
          <h2 id="invest-accounts" className="text-lg font-bold text-ink">Les comptes</h2>
          {list.isLoading ? <Loading label="Chargement des comptes" />
            : list.isError ? <Failed error={list.error} onRetry={() => list.refetch()} />
              : list.data!.accounts.length === 0 ? <Empty>Aucun compte n’est proposé pour le moment.</Empty>
                : (
                  <>
                    {!list.data!.salesOpen && <p className="text-sm text-ink-2 bg-surface-2 rounded-card px-4 py-3">Les achats ne sont pas ouverts pour le moment.</p>}
                    <motion.ul variants={listContainer} initial="hidden" animate="show" className="flex flex-col gap-3">
                      {list.data!.accounts.map((a) => <AccountCard key={a._id} a={a} />)}
                    </motion.ul>
                  </>
                )}
        </section>

        {investor && (
          <details className={card}>
            <summary className="cursor-pointer font-bold text-ink">Comment ça marche ?</summary>
            <div className="mt-3"><HowItWorks /></div>
          </details>
        )}
        <p className="text-sm text-ink bg-accent-soft rounded-tile px-3 py-2">Les revenus dépendent des commissions du compte. Ils ne sont pas garantis et peuvent être nuls.</p>
      </motion.div>
    </InvestPage>
  );
}
