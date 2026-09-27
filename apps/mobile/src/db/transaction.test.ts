import { describe, expect, it, vi } from "vitest";

import { withTransaction } from "./transaction";

describe("withTransaction", () => {
  it("wraps successful operations in begin and commit", async () => {
    const execAsync = vi.fn<(_: string) => Promise<void>>().mockResolvedValue(undefined);
    const db = { execAsync };

    const result = await withTransaction(db, async () => "done");

    expect(result).toBe("done");
    expect(execAsync.mock.calls).toEqual([["BEGIN TRANSACTION"], ["COMMIT"]]);
  });

  it("rolls back when the operation throws", async () => {
    const execAsync = vi.fn<(_: string) => Promise<void>>().mockResolvedValue(undefined);
    const db = { execAsync };
    const error = new Error("boom");

    await expect(
      withTransaction(db, async () => {
        throw error;
      })
    ).rejects.toThrow(error);

    expect(execAsync.mock.calls).toEqual([["BEGIN TRANSACTION"], ["ROLLBACK"]]);
  });
});
