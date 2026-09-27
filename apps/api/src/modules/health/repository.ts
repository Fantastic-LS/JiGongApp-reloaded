import {
  loadApiRuntimeConfig,
  type ApiRepositoryMode,
  type AuthRepositoryMode,
  type BusinessRepositoryMode,
  type CompanyRepositoryMode
} from "../../config/runtime.js";

export type HealthPayload = {
  status: "ok";
  service: "worklog-api";
  version: string;
  runtime: {
    nodeEnv: string;
    repositoryMode: ApiRepositoryMode;
    authRepositoryMode: AuthRepositoryMode;
    companyRepositoryMode: CompanyRepositoryMode;
    businessRepositoryMode: BusinessRepositoryMode;
    databaseUrlConfigured: boolean;
    releaseReady: boolean;
    blockers: string[];
  };
};

export const healthRepository = {
  async getHealth(): Promise<HealthPayload> {
    const config = loadApiRuntimeConfig();

    return {
      status: "ok",
      service: "worklog-api",
      version: "0.1.0",
      runtime: {
        nodeEnv: config.nodeEnv,
        repositoryMode: config.repositoryMode,
        authRepositoryMode: config.authRepositoryMode,
        companyRepositoryMode: config.companyRepositoryMode,
        businessRepositoryMode: config.businessRepositoryMode,
        databaseUrlConfigured: config.databaseUrlConfigured,
        releaseReady: config.releaseReady,
        blockers: config.blockers
      }
    };
  }
};
