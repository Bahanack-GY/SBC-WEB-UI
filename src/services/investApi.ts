import { sbcApiService } from './SBCApiService';
import type { ApiResponse } from './ApiResponse';
import type {
  InvestAccount, InvestAccountPage, InvestHolding, InvestListing, InvestMovement, InvestMyListings, InvestPayMethod,
  InvestPurchase, InvestRevenue, InvestRevenuePeriod, InvestStatement, InvestStatementDetail, InvestSummary, InvestTrade,
} from '../types/invest';

/** SBC Invest (invest-service, /api/invest). Every call returns the data or throws an InvestError. */

export class InvestError extends Error {
  status: number;
  code?: string;
  details?: Record<string, unknown>;
  constructor(res: ApiResponse, fallback: string) {
    // Below 0: no answer at all (ApiService's own English text is not for members).
    super(res.statusCode < 0 ? 'Pas de réponse du serveur. Vérifiez votre connexion et réessayez.' : res.body?.message || fallback);
    this.status = res.statusCode;
    this.code = res.body?.code;
    this.details = res.body?.details;
  }
}

/** No answer, or a server failure: the request may have gone through. */
export const outcomeUnknown = (e: unknown) => e instanceof InvestError && (e.status < 0 || e.status >= 500);

const I = '/invest';
const FALLBACK = 'SBC Invest ne répond pas. Réessayez dans un instant.';

async function data<T>(p: Promise<ApiResponse>): Promise<T> {
  const res = await p;
  if (!res.isSuccessByStatusCode) throw new InvestError(res, FALLBACK);
  return res.body?.data as T;
}
const get = <T>(path: string, queryParameters?: Record<string, string | number | undefined>) =>
  data<T>(sbcApiService.get(`${I}${path}`, { queryParameters, skipDeduplication: true }));
const post = <T>(path: string, body: Record<string, unknown> = {}) => data<T>(sbcApiService.post(`${I}${path}`, { body }));
const id = encodeURIComponent;

export const investApi = {
  summary: () => get<InvestSummary>('/me/summary'),
  accounts: () => get<{ salesOpen: boolean; holder?: boolean; accounts: InvestAccount[] }>('/accounts'),
  account: (accountId: string) => get<InvestAccountPage>(`/accounts/${id(accountId)}`),
  buy: (accountId: string, body: { parts: number; method: InvestPayMethod; infoSheetVersion: number; idempotencyKey: string; authCode?: string }) =>
    post<{ purchase: InvestPurchase; sessionId: string | null }>(`/accounts/${id(accountId)}/purchases`, body),
  /** One part of an account. */
  partRevenue: (accountId: string, period: InvestRevenuePeriod) => get<InvestRevenue>(`/accounts/${id(accountId)}/revenue`, { period }),
  /** The member's own parts, everywhere or in one account. */
  myRevenue: (period: InvestRevenuePeriod, accountId?: string) => get<InvestRevenue>('/me/revenue', { period, accountId }),
  holdings: () => get<InvestHolding[]>('/me/holdings'),
  purchases: (before?: string) => get<{ purchases: InvestPurchase[]; next: string | null }>('/me/purchases', { before }),
  purchase: (purchaseId: string) => get<InvestPurchase>(`/me/purchases/${id(purchaseId)}`),
  cancelPurchase: (purchaseId: string) => post<InvestPurchase>(`/me/purchases/${id(purchaseId)}/cancel`),
  movements: (before?: string) => get<{ movements: InvestMovement[]; next: string | null }>('/me/wallet/movements', { before }),
  transfer: (body: { amount: number; idempotencyKey: string }) =>
    post<{ amount: number; wallet: number; mainBalance: number }>('/me/wallet/transfer', body),
  statements: (before?: string) => get<{ statements: InvestStatement[]; next: string | null }>('/me/statements', { before }),
  statement: (statementId: string) => get<InvestStatementDetail>(`/me/statements/${id(statementId)}`),
  market: (q: { accountId?: string; page?: number } = {}) =>
    get<{ open: boolean; listings: InvestListing[]; page: number; next: number | null }>('/market', q),
  buyListing: (listingId: string, body: { parts: number; pricePerPart: number; infoSheetVersion: number; authCode: string; idempotencyKey: string }) =>
    post<InvestTrade>(`/market/${id(listingId)}/buy`, body),
  myListings: () => get<InvestMyListings>('/me/listings'),
  sell: (body: { accountId: string; parts: number; pricePerPart: number; authCode: string; idempotencyKey: string }) =>
    post<InvestListing>('/me/listings', body),
  cancelListing: (listingId: string) => post<InvestListing>(`/me/listings/${id(listingId)}/cancel`),
  trades: () => get<InvestTrade[]>('/me/trades'),
};
