import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { loadApiRuntimeConfig } from "../config/runtime.js";
import * as schema from "./schema.js";

export type ApiDatabaseClient = ReturnType<typeof createApiDatabaseClient>;

export function createApiDatabaseClient(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl?.trim()) {
    throw new Error("DATABASE_URL is required to create the PostgreSQL client");
  }

  const queryClient = postgres(databaseUrl, {
    max: 10,
    idle_timeout: 20
  });
  const db = drizzle(queryClient, { schema });

  return {
    db,
    queryClient,
    async close(): Promise<void> {
      await queryClient.end();
    }
  };
}

export function createApiDatabaseClientFromEnv() {
  const config = loadApiRuntimeConfig();

  if (!config.databaseUrlConfigured) {
    throw new Error("DATABASE_URL is required to create the PostgreSQL client");
  }

  return createApiDatabaseClient(process.env.DATABASE_URL);
}
