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
