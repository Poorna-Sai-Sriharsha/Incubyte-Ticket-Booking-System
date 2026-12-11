import { describe, expect, it, vi } from 'vitest';
import type { Connection } from 'mongoose';
import { inTransaction } from '../../src/shared/transaction';

/** The retry itself belongs to the MongoDB driver, so this checks our wrapper. */
const fakeConnection = () => {
  const endSession = vi.fn(async () => undefined);
  const withTransaction = vi.fn(async (work: () => Promise<unknown>) => work());
  const connection = {
    startSession: async () => ({ withTransaction, endSession }),
  } as unknown as Connection;
  return { connection, withTransaction, endSession };
};

describe('inTransaction', () => {
  it('runs the work in a transaction and returns its result', async () => {
    const { connection, withTransaction, endSession } = fakeConnection();

    const result = await inTransaction(connection, async () => 'done');

    expect(result).toBe('done');
    expect(withTransaction).toHaveBeenCalledTimes(1);
    expect(endSession).toHaveBeenCalledTimes(1);
  });

  // This simulates a retried callback by calling it twice. It does not raise a real
  // transient transaction error, so the retry itself is the driver's, not ours.
  it('returns the final result when the callback is retried', async () => {
    const endSession = vi.fn(async () => undefined);
    let runs = 0;
    const withTransaction = vi.fn(async (work: () => Promise<unknown>) => {
      await work();
      await work();
    });
    const connection = {
      startSession: async () => ({ withTransaction, endSession }),
    } as unknown as Connection;

    const result = await inTransaction(connection, async () => {
      runs += 1;
      return `attempt-${runs}`;
    });

    expect(runs).toBe(2);
    expect(result).toBe('attempt-2');
    expect(endSession).toHaveBeenCalledTimes(1);
  });

  it('ends the session and rethrows when the work fails', async () => {
    const { connection, endSession } = fakeConnection();

    await expect(
      inTransaction(connection, async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(endSession).toHaveBeenCalledTimes(1);
  });
});
