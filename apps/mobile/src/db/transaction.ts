export type TransactionDatabase = {
  execAsync(statement: string): Promise<unknown>;
};

export async function withTransaction<T>(
  db: TransactionDatabase,
  operation: () => Promise<T>
): Promise<T> {
  await db.execAsync("BEGIN TRANSACTION");

  try {
    const result = await operation();
    await db.execAsync("COMMIT");
    return result;
  } catch (error) {
    await db.execAsync("ROLLBACK");
    throw error;
  }
}
