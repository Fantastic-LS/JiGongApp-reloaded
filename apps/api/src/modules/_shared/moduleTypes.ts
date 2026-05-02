import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";

export type ApiModuleStatus = "shell" | "implemented" | "not_implemented";

export type ApiModuleDefinition = {
  name: string;
  path: string;
  description: string;
  status: ApiModuleStatus;
};

export type ModuleStatusPayload = {
  module: string;
  path: string;
  description: string;
  status: ApiModuleStatus;
  endpoints: readonly string[];
};

export type ModuleRepository = {
  getStatus(): Promise<ModuleStatusPayload>;
};

export type ModuleService = {
  getStatus(): Promise<ModuleStatusPayload>;
};

export type ModuleController = {
  getStatus(request: FastifyRequest, reply: FastifyReply): Promise<void>;
};

export type ApiModuleRegistration = {
  definition: ApiModuleDefinition;
  routes: FastifyPluginAsync;
};
