import type { FastifyPluginAsync } from "fastify";

import type {
  ApiModuleDefinition,
  ApiModuleRegistration,
  ModuleController,
  ModuleRepository,
  ModuleService,
  ModuleStatusPayload
} from "./moduleTypes.js";

export function createModuleRepository(
  definition: ApiModuleDefinition
): ModuleRepository {
  return {
    async getStatus(): Promise<ModuleStatusPayload> {
      return {
        module: definition.name,
        path: `/api/${definition.path}`,
        description: definition.description,
        status: definition.status,
        endpoints: [`GET /api/${definition.path}`]
      };
    }
  };
}

export function createModuleService(
  repository: ModuleRepository
): ModuleService {
  return {
    async getStatus(): Promise<ModuleStatusPayload> {
      return repository.getStatus();
    }
  };
}

export function createModuleController(service: ModuleService): ModuleController {
  return {
    async getStatus(_request, reply): Promise<void> {
      const status = await service.getStatus();
      await reply.send(status);
    }
  };
}

export function createModuleRoutes(controller: ModuleController): FastifyPluginAsync {
  return async (app) => {
    app.get("/", controller.getStatus);
  };
}

export function createApiModule(
  definition: ApiModuleDefinition,
  routes: FastifyPluginAsync
): ApiModuleRegistration {
  return {
    definition,
    routes
  };
}
