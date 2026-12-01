import { beforeEach, describe, expect, it } from 'vitest';
import { clearPendingWithdrawalCode, loadPendingWithdrawalCode, savePendingWithdrawalCode } from './pendingWithdrawalCode';

beforeEach(() => localStorage.clear());

describe('pendingWithdrawalCode', () => {
  it('keeps the withdrawal 10 minutes for the member who started it', () => {
    savePendingWithdrawalCode({ withdrawalId: 'TX1', withdrawalAmount: 5000, withdrawalCurrency: 'XAF', userId: 'u1' }, 1_000);
    expect(loadPendingWithdrawalCode('u1', 1_000 + 9 * 60_000)?.withdrawalId).toBe('TX1');
    expect(loadPendingWithdrawalCode(null, 1_000 + 9 * 60_000)?.withdrawalId).toBe('TX1'); // member not loaded yet
    expect(loadPendingWithdrawalCode('u1', 1_000 + 10 * 60_000)).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('never resumes another member’s withdrawal', () => {
    savePendingWithdrawalCode({ withdrawalId: 'TX1', userId: 'u1' });
    expect(loadPendingWithdrawalCode('u2')).toBeNull();
    expect(loadPendingWithdrawalCode('u1')).toBeNull(); // dropped once refused
  });

  it('clear and broken data', () => {
    savePendingWithdrawalCode({ withdrawalId: 'TX1' });
    clearPendingWithdrawalCode();
    expect(loadPendingWithdrawalCode('u1')).toBeNull();
    localStorage.setItem('sbc.pendingWithdrawalCode', '{not json');
    expect(loadPendingWithdrawalCode('u1')).toBeNull();
  });
});
