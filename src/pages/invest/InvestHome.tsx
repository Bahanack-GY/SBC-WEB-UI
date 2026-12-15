import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, ChartIncreaseIcon, Exchange01Icon, PieChartIcon } from '@hugeicons/core-free-icons';
import { useInvestAccounts, useInvestSummary } from '../../hooks/useInvest';
import { ACCOUNT_STATUS, money, parts, plural } from '../../components/invest/format';
import { Badge, card, Empty, Failed, InvestPage, Loading } from '../../components/invest/ui';
import { listContainer, listItem, sectionRise, sequence } from '../../utils/motion';
import { cn } from '../../lib/utils';
import type { InvestAccount } from '../../types/invest';

function AccountCard({ a }: { a: InvestAccount }) {
  const sold = Math.min(100, Math.round((a.soldParts / Math.max(1, a.totalParts)) * 100));
  const s = ACCOUNT_STATUS[a.status];
  return (
    <motion.li variants={listItem}>
      <Link to={`/invest/comptes/${a._id}`} className={cn(card, 'flex flex-col gap-3 hover:border-primary transition-colors')}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-bold text-ink min-w-0 break-words">{a.name}</h3>
          <Badge {...s} />
        </div>
        {a.description && <p className="text-sm text-ink-2 line-clamp-2">{a.description}</p>}
        <div>
          <div className="h-2 rounded-pill bg-surface-2 overflow-hidden" role="progressbar" aria-valuenow={sold} aria-valuemin={0} aria-valuemax={100} aria-label="Parts vendues">
            <div className="h-full rounded-pill bg-primary" style={{ width: `${sold}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-ink-3">
            {plural(a.soldParts, 'part vendue', 'parts vendues')} sur {a.totalParts.toLocaleString('fr-FR')}
            {a.status === 'selling' && ` · ${a.availableParts > 0 ? plural(a.availableParts, 'disponible', 'disponibles') : 'plus de part disponible'}`}
          </p>
        </div>
        <p className="flex items-center justify-between text-sm">
          <span className="font-bold text-ink">{money(a.unitPrice)} <span className="font-normal text-ink-2">la part</span></span>
          <HugeiconsIcon icon={ArrowRight01Icon} size={18} className="text-ink-3" />
        </p>
      </Link>
    </motion.li>
  );
}

/** SBC Invest: the member's figures and the accounts whose parts are sold. */
export default function InvestHome() {
  const summary = useInvestSummary();
  const list = useInvestAccounts();
  const s = summary.data;
  const tile = 'flex items-center gap-3 p-3 rounded-card border border-border bg-surface text-sm font-semibold text-ink';
  return (
    <InvestPage title="SBC Invest">
      <motion.div variants={sequence} initial="hidden" animate="show" className="flex flex-col gap-4">
        {s ? (
          <motion.section variants={sectionRise} className="bg-primary text-white rounded-card p-5" aria-label="Mon portefeuille Invest">
            <p className="text-sm text-white/80">Portefeuille Invest</p>
            <p className="text-3xl font-bold tabular-nums" data-testid="invest-wallet">{money(s.wallet)}</p>
            <dl className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-white/20">
              <div><dt className="text-xs text-white/80">Mes parts</dt><dd className="text-lg font-semibold tabular-nums">{s.totals.parts.toLocaleString('fr-FR')}</dd></div>
              <div><dt className="text-xs text-white/80">Investi</dt><dd className="text-lg font-semibold tabular-nums">{money(s.totals.invested)}</dd></div>
              <div><dt className="text-xs text-white/80">Revenus reçus</dt><dd className="text-lg font-semibold tabular-nums">{money(s.totals.received)}</dd></div>
            </dl>
          </motion.section>
        ) : summary.isError ? <Failed error={summary.error} onRetry={() => summary.refetch()} /> : null}

        <motion.nav variants={sectionRise} className="grid grid-cols-2 gap-3" aria-label="SBC Invest">
          <Link to="/invest/portefeuille" className={tile}>
            <span className="size-9 grid place-items-center rounded-tile bg-primary-soft text-primary shrink-0"><HugeiconsIcon icon={PieChartIcon} size={20} /></span>
            Mes parts
          </Link>
          {s?.open.resale ? (
            <Link to="/invest/revente" className={tile}>
              <span className="size-9 grid place-items-center rounded-tile bg-accent-soft text-accent shrink-0"><HugeiconsIcon icon={Exchange01Icon} size={20} /></span>
              Revente
            </Link>
          ) : (
            <Link to="/invest/portefeuille?onglet=releves" className={tile}>
              <span className="size-9 grid place-items-center rounded-tile bg-success-soft text-success shrink-0"><HugeiconsIcon icon={ChartIncreaseIcon} size={20} /></span>
              Mes relevés
            </Link>
          )}
        </motion.nav>

        <motion.section variants={sectionRise} className={cn(card, 'flex flex-col gap-2')} aria-labelledby="invest-how">
          <h2 id="invest-how" className="font-bold text-ink">Comment ça marche ?</h2>
          <ol className="list-decimal pl-5 text-sm text-ink-2 flex flex-col gap-1.5">
            <li>SBC crée un compte et le partage en parts. Vous en achetez une ou plusieurs.</li>
            <li>Ce compte parraine des membres. Ses commissions, moins la part de SBC, sont partagées entre toutes les parts.</li>
            <li>Vos revenus arrivent dans votre portefeuille Invest, puis sur votre solde SBC quand vous le décidez.</li>
          </ol>
          <p className="text-sm text-ink bg-accent-soft rounded-tile px-3 py-2">Les revenus dépendent des commissions du compte. Ils ne sont pas garantis et peuvent être nuls.</p>
        </motion.section>

        <section className="flex flex-col gap-3" aria-labelledby="invest-accounts">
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
        {s && s.totals.parts > 0 && <p className="text-xs text-ink-3">Vous détenez {parts(s.totals.parts)} dans {s.totals.accounts} compte{s.totals.accounts > 1 ? 's' : ''}.</p>}
      </motion.div>
    </InvestPage>
  );
}
