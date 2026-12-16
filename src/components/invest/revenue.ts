import { day } from './format';
import type { InvestRevenue, InvestRevenuePeriod } from '../../types/invest';

export const PERIODS: { key: InvestRevenuePeriod; label: string; long: string; before: string }[] = [
  { key: '1m', label: '1 M', long: '30 derniers jours', before: 'aux 30 jours d’avant' },
  { key: '3m', label: '3 M', long: '3 derniers mois', before: 'aux 3 mois d’avant' },
  { key: '6m', label: '6 M', long: '6 derniers mois', before: 'aux 6 mois d’avant' },
  { key: '1y', label: '1 an', long: '12 derniers mois', before: 'aux 12 mois d’avant' },
  { key: 'all', label: 'Tout', long: 'Depuis le début', before: '' },
];

/** « le 3 déc. 2026 », « semaine du 3 déc. 2026 », « décembre 2026 ». */
export const stepLabel = (d: Pick<InvestRevenue, 'step'>, at: string) =>
  d.step === 'month' ? new Date(at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : d.step === 'week' ? `Semaine du ${day(at)}` : day(at);
