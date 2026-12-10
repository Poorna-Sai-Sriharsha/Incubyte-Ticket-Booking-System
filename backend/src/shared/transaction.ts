import type { ClientSession, Connection } from 'mongoose';

/**
 * Runs work in a transaction and retries transient errors.
 * The callback may run more than once, so it must contain only database work
 * that is safe to repeat, and every operation must use the given session.
 */
export async function inTransaction<T>(
  connection: Connection,
  work: (session: ClientSession) => Promise<T>,
): Promise<T> {
  const session = await connection.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result as T;
  } finally {
    await session.endSession();
  }
}
