// SBC Invest (invest-service, /api/invest). Contract: server docs/invest/CONTRACT.md.
// Amounts: whole francs unless said otherwise.

export type InvestAccountStatus = 'selling' | 'paused' | 'active' | 'closing' | 'closed';
export type InvestPayMethod = 'balance' | 'mobile_money' | 'invest_wallet';
export type InvestPurchaseStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'expired' | 'refunded';

export interface InvestSummary {
  wallet: number;
  mainBalance: number;
  totals: { parts: number; accounts: number; invested: number; received: number };
  open: { sales: boolean; transfers: boolean; resale: boolean };
  minTransfer: number;
}

export interface InvestAccount {
  _id: string;
  name: string;
  description: string;
  status: InvestAccountStatus;
  totalParts: number;
  unitPrice: number;
  soldParts: number;
  availableParts: number;
  maxPartsPerMember: number;
  maxPartsPerPurchase: number;
  sbcCutPct: number;
  durationMonths: number;
  allowedCountries: string[];
  infoSheetVersion: number | null;
  openedAt: string | null;
  endsAt: string | null;
  /** Closed by SBC before its term. */
  endedEarly?: boolean;
  /** In the list only: revenue of one part over the last 30 days, and its running total over 12 weeks. */
  trend?: { last30: number; points: number[] } | null;
}

export type InvestRevenuePeriod = '1m' | '3m' | '6m' | '1y' | 'all';
/**
 * Revenue by the day each commission arrived, for the parts held then. Francs, with decimals.
 * `waiting`: of all time, not shared yet. `previous`: the same length just before, null when not comparable.
 */
export interface InvestRevenue {
  period: InvestRevenuePeriod;
  step: 'day' | 'week' | 'month';
  from: string;
  to: string;
  points: { at: string; amount: number; total: number }[];
  total: number;
  previous: number | null;
  waiting: number;
}

/** Early closure: what the member is given back, on their SBC balance. `amount` is null until SBC approves it. */
export interface InvestCloseRefund { status: 'waiting' | 'paid' | 'none'; amount: number | null; paidAt: string | null }

export interface InvestInfoSheet { version: number; text: string; updatedAt: string }
/** One paid sharing. `perPart` can have decimals. */
export interface InvestHistoryRow { from: string; to: string; perPart: number; commissions: number }

export interface InvestAccountPage {
  salesOpen: boolean;
  account: InvestAccount & { infoSheet: InvestInfoSheet | null };
  history: InvestHistoryRow[];
  mine: { parts: number; reservedParts: number; listedParts: number; received: number; canStillBuy: number; closeRefund?: InvestCloseRefund | null };
}

export interface InvestPurchase {
  _id: string;
  accountId: string;
  accountName?: string | null;
  parts: number;
  unitPrice: number;
  amount: number;
  method: InvestPayMethod;
  status: InvestPurchaseStatus;
  reservedUntil: string | null;
  paymentSessionId: string | null;
  createdAt: string;
  settledAt: string | null;
}

export interface InvestHolding {
  accountId: string;
  accountName: string | null;
  status: InvestAccountStatus | null;
  parts: number;
  reservedParts: number;
  listedParts: number;
  sharePct: number | null;
  invested: number;
  received: number;
  firstPaidAt: string | null;
  endsAt: string | null;
  closeRefund?: InvestCloseRefund | null;
}

export interface InvestMovement {
  _id: string;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  balanceAfter: number | null;
  kind: string;
  label: string;
  description?: string | null;
  at: string;
}

export type InvestStatementKind = 'monthly' | 'manual' | 'final' | null;
export interface InvestStatement {
  _id: string;
  accountId: string;
  accountName: string | null;
  kind: InvestStatementKind;
  monthKey: string | null;
  from: string;
  to: string;
  parts: number;
  amount: number;
  paidAt: string | null;
}

export interface InvestStatementDetail extends Omit<InvestStatement, 'parts' | 'amount'> {
  mine: { parts: number; amount: number; carriedIn: number; carriedOut: number };
  account: {
    commissions: number; commissionCount: number; reversals: number; net: number;
    sbcCutPct: number; sbcCut: number; totalParts: number; perPart: number;
    filleuls: { signups: number; activated: number } | null;
  };
}

export interface InvestListing {
  _id: string;
  accountId: string;
  accountName: string | null;
  unitPrice: number | null;
  parts: number;
  available: number;
  pricePerPart: number;
  status: 'open' | 'sold' | 'cancelled' | 'closed' | string;
  mine: boolean;
  closedReason: string | null;
  createdAt: string;
}

export interface InvestSellable {
  accountId: string;
  accountName: string | null;
  unitPrice: number | null;
  parts: number;
  listed: number;
  sellable: number;
  nextAt: string | null;
  price: { min: number; max: number };
}

export interface InvestMyListings { open: boolean; feePct: number; holdDays: number; listings: InvestListing[]; sellable: InvestSellable[] }

export interface InvestTrade {
  _id: string;
  accountId: string;
  accountName: string | null;
  side: 'buy' | 'sell';
  parts: number;
  pricePerPart: number;
  amount: number;
  fee: number;
  status: 'pending' | 'completed' | 'failed';
  createdAt: string;
  completedAt: string | null;
}
