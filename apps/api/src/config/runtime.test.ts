import { describe, expect, it } from "vitest";

import { assertApiRuntimeConfig, loadApiRuntimeConfig } from "./runtime.js";

describe("api runtime config", () => {
  it("reports in-memory repositories as not release ready", () => {
    const config = loadApiRuntimeConfig({
      NODE_ENV: "development"
    });

    expect(config.repositoryMode).toBe("memory");
    expect(config.authRepositoryMode).toBe("memory");
    expect(config.companyRepositoryMode).toBe("memory");
    expect(config.releaseReady).toBe(false);
    expect(config.blockers).toContain(
      "Auth repository is still using an in-memory implementation"
    );
  });

  it("can report postgres auth with remaining company and business repository blockers", () => {
    const config = loadApiRuntimeConfig({
      NODE_ENV: "development",
      DATABASE_URL: "postgres://worklog:worklog@127.0.0.1:5432/worklog",
      AUTH_REPOSITORY_MODE: "postgres"
    });

    expect(config.repositoryMode).toBe("partial-postgres");
    expect(config.authRepositoryMode).toBe("postgres");
    expect(config.companyRepositoryMode).toBe("memory");
    expect(config.releaseReady).toBe(false);
    expect(config.blockers).toContain(
      "Company repository is still using an in-memory implementation"
    );
  });

  it("can report postgres auth and company with remaining business repository blockers", () => {
    const config = loadApiRuntimeConfig({
      NODE_ENV: "development",
      DATABASE_URL: "postgres://worklog:worklog@127.0.0.1:5432/worklog",
      AUTH_REPOSITORY_MODE: "postgres",
      COMPANY_REPOSITORY_MODE: "postgres"
    });

    expect(config.repositoryMode).toBe("partial-postgres");
    expect(config.authRepositoryMode).toBe("postgres");
    expect(config.companyRepositoryMode).toBe("postgres");
    expect(config.releaseReady).toBe(false);
    expect(config.blockers).toContain(
      "Worker, work-log, sync, export, and backup API repositories are still using in-memory or placeholder implementations"
    );
  });

  it("blocks production when development verification code echo is enabled", () => {
    const config = loadApiRuntimeConfig({
      NODE_ENV: "production",
      ALLOW_DEV_VERIFICATION_CODE: "true",
      ALLOW_IN_MEMORY_REPOSITORIES: "true"
    });

    expect(() => assertApiRuntimeConfig(config)).toThrow(
      /ALLOW_DEV_VERIFICATION_CODE/
    );
  });

  it("blocks production in-memory repositories unless explicitly allowed for demo use", () => {
    const config = loadApiRuntimeConfig({
      NODE_ENV: "production"
    });

    expect(() => assertApiRuntimeConfig(config)).toThrow(
      /in-memory repositories/
    );
  });
});
