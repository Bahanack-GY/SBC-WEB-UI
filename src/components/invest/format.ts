import { plural } from '../impact/stages';
import type { InvestAccountStatus, InvestPayMethod, InvestPurchaseStatus, InvestStatement } from '../../types/invest';

export { plural };
export const money = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} F`;
export const parts = (n: number) => plural(n, 'part', 'parts');
export const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthOf = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return cap(new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
};
export const statementTitle = (s: Pick<InvestStatement, 'kind' | 'monthKey' | 'from' | 'to'>) =>
  s.kind === 'final' ? 'Dernier partage' : s.kind === 'monthly' && s.monthKey ? monthOf(s.monthKey) : `Du ${day(s.from)} au ${day(s.to)}`;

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
export const METHOD: Record<InvestPayMethod, string> = {
  balance: 'Solde SBC', mobile_money: 'Mobile Money', invest_wallet: 'Portefeuille Invest',
};
