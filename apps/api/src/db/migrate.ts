import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { createApiDatabaseClientFromEnv } from "./client.js";

type MigrationRow = { name: string };

async function runMigrations(): Promise<void> {
  const client = createApiDatabaseClientFromEnv();
  const folder = join(process.cwd(), "src", "db", "migrations");

  try {
    await client.queryClient.unsafe(
      "CREATE TABLE IF NOT EXISTS worklog_schema_migrations (name text PRIMARY KEY NOT NULL, applied_at timestamptz NOT NULL)"
    );

    const appliedRows = await client.queryClient.unsafe<MigrationRow[]>(
      "SELECT name FROM worklog_schema_migrations"
    );
    const applied = new Set(appliedRows.map((row) => row.name));
    const names = (await readdir(folder))
      .filter((name) => name.endsWith(".sql"))
      .sort();

    for (const name of names) {
      if (applied.has(name)) {
        continue;
      }

      const sqlText = await readFile(join(folder, name), "utf8");
      await client.queryClient.begin(async (transaction) => {
        await transaction.unsafe(sqlText);
        await transaction.unsafe(
          "INSERT INTO worklog_schema_migrations (name, applied_at) VALUES ($1, now())",
          [name]
        );
      });
      process.stdout.write("Applied " + name + "\n");
    }
  } finally {
    await client.close();
  }
}

runMigrations().catch((error: unknown) => {
  process.stderr.write(
    "Database migration failed: " +
      (error instanceof Error ? error.message : "unknown error") +
      "\n"
  );
  process.exitCode = 1;
});
