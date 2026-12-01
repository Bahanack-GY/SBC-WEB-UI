/**
 * The withdrawal waiting for its code, kept on the device for a few minutes.
 *
 * The member leaves the browser to read the code in the authenticator app. On a phone with
 * little memory Android closes the browser meanwhile (« Mémoire insuffisante »), and the
 * reloaded /otp page can come back without its navigation state: it then sent the member to
 * /connexion, which bounced them to the home page, and every attempt ended the same way
 * (prod, 2026-12-01). /otp now picks the withdrawal back up from here.
 *
 * Only ids and the amount are kept (never a code), for as long as the server keeps the request
 * open (10 minutes), and only for the member who started it.
 */
const KEY = 'sbc.pendingWithdrawalCode';
export const PENDING_WITHDRAWAL_CODE_TTL_MS = 10 * 60 * 1000;

export type PendingWithdrawalCode = {
  withdrawalId: string;
  withdrawalAmount?: number;
  withdrawalCurrency?: string;
  confirmWith?: string;
  userId?: string | null;
  savedAt: number;
};

export function savePendingWithdrawalCode(p: Omit<PendingWithdrawalCode, 'savedAt'>, now = Date.now()): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...p, savedAt: now }));
  } catch { /* private mode or storage off: the page simply cannot resume */ }
}

export function loadPendingWithdrawalCode(userId: string | null | undefined, now = Date.now()): PendingWithdrawalCode | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as PendingWithdrawalCode;
    const fresh = typeof p?.savedAt === 'number' && now - p.savedAt >= 0 && now - p.savedAt < PENDING_WITHDRAWAL_CODE_TTL_MS;
    const sameMember = !p?.userId || !userId || p.userId === userId;
    if (!p?.withdrawalId || !fresh || !sameMember) {
      clearPendingWithdrawalCode();
      return null;
    }
    return p;
  } catch {
    return null;
  }
}

export function clearPendingWithdrawalCode(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
