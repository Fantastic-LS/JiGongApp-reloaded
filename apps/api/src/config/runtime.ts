export type ApiRepositoryMode = "memory" | "partial-postgres" | "postgres";
export type AuthRepositoryMode = "memory" | "postgres";
export type CompanyRepositoryMode = "memory" | "postgres";
export type BusinessRepositoryMode = "memory" | "postgres";

export type ApiRuntimeConfig = {
  nodeEnv: string;
  repositoryMode: ApiRepositoryMode;
  authRepositoryMode: AuthRepositoryMode;
  companyRepositoryMode: CompanyRepositoryMode;
  businessRepositoryMode: BusinessRepositoryMode;
  allowDevVerificationCode: boolean;
  allowInMemoryRepositories: boolean;
  databaseUrlConfigured: boolean;
  releaseReady: boolean;
  blockers: string[];
};

function isEnabled(value: string | undefined): boolean {
  return value === "true" || value === "1";
}

export function loadApiRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env
): ApiRuntimeConfig {
  const nodeEnv = env.NODE_ENV ?? "development";
  const authRepositoryMode: AuthRepositoryMode =
    env.AUTH_REPOSITORY_MODE === "postgres" ? "postgres" : "memory";
  const companyRepositoryMode: CompanyRepositoryMode =
    env.COMPANY_REPOSITORY_MODE === "postgres" ? "postgres" : "memory";
  const businessRepositoryMode: BusinessRepositoryMode =
    env.BUSINESS_REPOSITORY_MODE === "postgres" ? "postgres" : "memory";
  const allowDevVerificationCode = isEnabled(env.ALLOW_DEV_VERIFICATION_CODE);
  const allowInMemoryRepositories = isEnabled(env.ALLOW_IN_MEMORY_REPOSITORIES);
  const databaseUrlConfigured = Boolean(env.DATABASE_URL?.trim());
  const blockers: string[] = [];

  if (!databaseUrlConfigured) {
    blockers.push("DATABASE_URL is not configured");
  }

  if (authRepositoryMode === "memory") {
    blockers.push("Auth repository is still using an in-memory implementation");
  }

  if (companyRepositoryMode === "memory") {
    blockers.push("Company repository is still using an in-memory implementation");
  }

  if (businessRepositoryMode === "memory") {
    blockers.push("Worker, work-log, and sync API repositories are still using in-memory implementations");
  }

  if (nodeEnv === "production" && allowDevVerificationCode) {
    blockers.push("ALLOW_DEV_VERIFICATION_CODE must be disabled in production");
  }

  if (
    nodeEnv === "production" &&
    blockers.some((blocker) => blocker.includes("in-memory")) &&
    !allowInMemoryRepositories
  ) {
    blockers.push(
      "Production cannot run with in-memory repositories unless explicitly allowed for a non-production demo"
    );
  }

  return {
    nodeEnv,
    repositoryMode:
      authRepositoryMode === "postgres" &&
      companyRepositoryMode === "postgres" &&
      businessRepositoryMode === "postgres"
        ? "postgres"
        : authRepositoryMode === "postgres" ||
            companyRepositoryMode === "postgres" ||
            businessRepositoryMode === "postgres"
          ? "partial-postgres"
          : "memory",
    authRepositoryMode,
    companyRepositoryMode,
    businessRepositoryMode,
    allowDevVerificationCode,
    allowInMemoryRepositories,
    databaseUrlConfigured,
    releaseReady: blockers.length === 0,
    blockers
  };
}

export function assertApiRuntimeConfig(config = loadApiRuntimeConfig()): void {
  const fatalErrors = config.blockers.filter((blocker) => {
    if (config.nodeEnv !== "production") {
      return false;
    }

    if (blocker.includes("in-memory") && config.allowInMemoryRepositories) {
      return false;
    }

    return true;
  });

  if (fatalErrors.length > 0) {
    throw new Error(`API runtime configuration is not release safe: ${fatalErrors.join("; ")}`);
  }
}
