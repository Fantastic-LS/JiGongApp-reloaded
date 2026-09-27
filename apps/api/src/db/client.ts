import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { loadApiRuntimeConfig } from "../config/runtime.js";
import * as schema from "./schema.js";

export type ApiDatabaseClient = ReturnType<typeof createApiDatabaseClient>;
let environmentClient: ApiDatabaseClient | null = null;
let environmentClientKey: string | null = null;

function getConfiguredPoolSize(): number {
  const configuredMaxConnections = Number(
    process.env.API_DATABASE_MAX_CONNECTIONS ?? 10
  );
  return Number.isInteger(configuredMaxConnections) && configuredMaxConnections > 0
    ? configuredMaxConnections
    : 10;
}

export function createApiDatabaseClient(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl?.trim()) {
    throw new Error("DATABASE_URL is required to create the PostgreSQL client");
  }

  const queryClient = postgres(databaseUrl, {
    max: getConfiguredPoolSize(),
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

  const databaseUrl = process.env.DATABASE_URL!;
  const clientKey = databaseUrl + "|pool=" + getConfiguredPoolSize();
  if (environmentClient && environmentClientKey === clientKey) {
    return environmentClient;
  }

  environmentClient = createApiDatabaseClient(databaseUrl);
  environmentClientKey = clientKey;
  return environmentClient;
}
