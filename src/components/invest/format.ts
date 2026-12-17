import { plural } from '../impact/stages';
import type { InvestAccount, InvestAccountStatus, InvestCloseRefund, InvestPayMethod, InvestPurchaseStatus, InvestStatement } from '../../types/invest';

export { plural };
export const money = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} F`;
export const parts = (n: number) => plural(n, 'part', 'parts');
export const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
/** « du 1 nov. 2026 au 30 nov. 2026 », « le 15 déc. 2026 » when it starts and ends the same day. */
export const period = (from: string | null | undefined, to: string | null | undefined) => (day(from) === day(to) ? `le ${day(to)}` : `du ${day(from)} au ${day(to)}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthOf = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return cap(new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
};
export const statementTitle = (s: Pick<InvestStatement, 'kind' | 'monthKey' | 'from' | 'to'>) =>
  s.kind === 'final' ? 'Dernier partage' : s.kind === 'monthly' && s.monthKey ? monthOf(s.monthKey) : cap(period(s.from, s.to));

export const ACCOUNT_STATUS: Record<InvestAccountStatus, { label: string; tone: string }> = {
  selling: { label: 'En vente', tone: 'bg-success-soft text-success' },
  paused: { label: 'Vente en pause', tone: 'bg-accent-soft text-ink' },
  active: { label: 'Vente terminée', tone: 'bg-primary-soft text-primary' },
  closing: { label: 'Clôture en cours', tone: 'bg-accent-soft text-ink' },
  closed: { label: 'Clôturé', tone: 'bg-surface-2 text-ink-2' },
};
export const PURCHASE_STATUS: Record<InvestPurchaseStatus, { label: string; tone: string }> = {
  pending: { label: 'En attente', tone: 'bg-accent-soft text-ink' },
  paid: { label: 'Payé', tone: 'bg-success-soft text-success' },
  failed: { label: 'Échoué', tone: 'bg-danger-soft text-danger' },
  cancelled: { label: 'Annulé', tone: 'bg-surface-2 text-ink-2' },
  expired: { label: 'Expiré', tone: 'bg-surface-2 text-ink-2' },
  refunded: { label: 'Remboursé', tone: 'bg-primary-soft text-primary' },
};
/** Refund after an early closure, in a few words. */
export const refundLabel = (r: InvestCloseRefund): string =>
  r.status === 'none' ? 'Rien à rembourser' : r.status === 'paid' ? money(r.amount ?? 0) : 'En cours';
export const METHOD: Record<InvestPayMethod, string> = {
  balance: 'Solde SBC', mobile_money: 'Mobile Money', invest_wallet: 'Portefeuille Invest',
};
/**
 * « 17 parts vendues sur 2 000 · 32 en cours d’achat · 1 951 disponibles ». The parts held while
 * members pay are said apart, so that the figures always add up to the total.
 */
export const soldLine = (a: Pick<InvestAccount, 'status' | 'totalParts' | 'soldParts' | 'availableParts'>): string => {
  const sold = `${plural(a.soldParts, 'part vendue', 'parts vendues')} sur ${a.totalParts.toLocaleString('fr-FR')}`;
  if (a.status !== 'selling') return sold;
  const held = Math.max(0, a.totalParts - a.soldParts - a.availableParts);
  return [sold, held > 0 && `${held.toLocaleString('fr-FR')} en cours d’achat`, a.availableParts > 0 ? plural(a.availableParts, 'disponible', 'disponibles') : 'plus de part disponible'].filter(Boolean).join(' · ');
};
