import { useCallback, useRef } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { investApi, outcomeUnknown } from '../services/investApi';
import { hasSession } from '../utils/apiHelpers';
import { newIdempotencyKey } from './useImpactCandidate';
import type { InvestRevenuePeriod } from '../types/invest';

export const investKeys = {
  all: ['invest'] as const,
  summary: ['invest', 'summary'] as const,
  accounts: ['invest', 'accounts'] as const,
  account: (id: string) => ['invest', 'account', id] as const,
  holdings: ['invest', 'holdings'] as const,
  revenue: (what: string, accountId: string, period: string) => ['invest', 'revenue', what, accountId, period] as const,
  purchases: ['invest', 'purchases'] as const,
  movements: ['invest', 'movements'] as const,
  statements: ['invest', 'statements'] as const,
  statement: (id: string) => ['invest', 'statement', id] as const,
  market: (accountId: string) => ['invest', 'market', accountId] as const,
  listings: ['invest', 'my-listings'] as const,
  trades: ['invest', 'trades'] as const,
};

/** While a payment or a resale is not settled, look again this often. */
const FOLLOW_MS = 8000;

export const useInvestSummary = (enabled = true) =>
  useQuery({ queryKey: investKeys.summary, queryFn: investApi.summary, staleTime: 30_000, retry: 1, enabled });
export const useInvestAccounts = (opts: { enabled?: boolean; staleTime?: number } = {}) =>
  useQuery({ queryKey: investKeys.accounts, queryFn: investApi.accounts, staleTime: opts.staleTime ?? 30_000, retry: 1, enabled: opts.enabled ?? true });
export const useInvestAccount = (id: string | undefined) =>
  useQuery({ queryKey: investKeys.account(id ?? ''), queryFn: () => investApi.account(id!), enabled: !!id, staleTime: 15_000, retry: 1 });
export const useInvestHoldings = (enabled = true) => useQuery({ queryKey: investKeys.holdings, queryFn: investApi.holdings, staleTime: 15_000, retry: 1, enabled });
/** `mine`: the member's parts (all of them without `accountId`); else one part of the account. */
export const useInvestRevenue = (mine: boolean, accountId: string | undefined, period: InvestRevenuePeriod) =>
  useQuery({
    queryKey: investKeys.revenue(mine ? 'me' : 'part', accountId ?? '', period),
    queryFn: () => (mine ? investApi.myRevenue(period, accountId) : investApi.partRevenue(accountId!, period)),
    staleTime: 60_000, retry: 1, placeholderData: keepPreviousData,
  });
export const useInvestStatement = (id: string | undefined) =>
  useQuery({ queryKey: investKeys.statement(id ?? ''), queryFn: () => investApi.statement(id!), enabled: !!id, retry: 1 });
export const useMyListings = () => useQuery({ queryKey: investKeys.listings, queryFn: investApi.myListings, staleTime: 15_000, retry: 1 });

export const useMyTrades = () =>
  useQuery({
    queryKey: investKeys.trades, queryFn: investApi.trades, staleTime: 15_000, retry: 1,
    refetchInterval: (q) => (q.state.data?.some((t) => t.status === 'pending') ? FOLLOW_MS : false),
  });

export const useMyPurchases = () =>
  useInfiniteQuery({
    queryKey: investKeys.purchases, queryFn: ({ pageParam }) => investApi.purchases(pageParam), initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined, retry: 1,
    refetchInterval: (q) => (q.state.data?.pages[0]?.purchases.some((p) => p.status === 'pending') ? FOLLOW_MS : false),
  });
export const useMovements = (enabled: boolean) =>
  useInfiniteQuery({
    queryKey: investKeys.movements, queryFn: ({ pageParam }) => investApi.movements(pageParam), initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined, retry: 1, enabled,
  });
export const useStatements = (enabled: boolean) =>
  useInfiniteQuery({
    queryKey: investKeys.statements, queryFn: ({ pageParam }) => investApi.statements(pageParam), initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined, retry: 1, enabled,
  });
export const useMarket = (accountId: string) =>
  useInfiniteQuery({
    queryKey: investKeys.market(accountId), queryFn: ({ pageParam }) => investApi.market({ accountId: accountId || undefined, page: pageParam }),
    initialPageParam: 1, getNextPageParam: (last) => last.next ?? undefined, retry: 1,
  });

/**
 * Whether to show SBC Invest in the menus: buying is open for this member, or they already hold
 * parts. False while the server does not answer.
 */
export const useInvestAccess = (enabled = true): boolean => {
  const { data } = useInvestAccounts({ enabled: enabled && hasSession(), staleTime: 10 * 60_000 });
  return !!data && (data.salesOpen || !!data.holder);
};

/** Money or parts moved: everything SBC Invest shows is read again. */
export const useInvestRefresh = () => {
  const client = useQueryClient();
  return useCallback(() => client.invalidateQueries({ queryKey: investKeys.all }), [client]);
};

/**
 * The key of one money action. The same key goes out again when the last answer was lost
 * (the server then answers with the first attempt instead of doing it twice); a clear
 * refusal, a success or another choice (`what`) gets a new one.
 */
export const useActionKey = () => {
  const ref = useRef<{ what: string; key: string } | null>(null);
  const keyFor = useCallback((what: string) => {
    if (ref.current?.what !== what) ref.current = { what, key: newIdempotencyKey() };
    return ref.current.key;
  }, []);
  const settle = useCallback((err?: unknown) => { if (!err || !outcomeUnknown(err)) ref.current = null; }, []);
  return { keyFor, settle };
};
