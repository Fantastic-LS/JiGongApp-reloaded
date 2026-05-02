import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";

import { registerHealthRoutes } from "./modules/health/routes.js";
import { apiModules } from "./modules/index.js";

export async function createApiApp(
  options: FastifyServerOptions = {}
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: true,
    ...options
  });

  await app.register(registerHealthRoutes);

  for (const module of apiModules) {
    await app.register(module.routes, {
      prefix: `/api/${module.definition.path}`
    });
  }

  return app;
}
