import type { FastifyPluginAsync } from "fastify";

import { healthController } from "./controller.js";

export const registerHealthRoutes: FastifyPluginAsync = async (app) => {
  app.get("/health", healthController.getHealth);
};
