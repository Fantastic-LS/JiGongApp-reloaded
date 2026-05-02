import type { FastifyPluginAsync } from "fastify";

import { syncController } from "./controller.js";

export const syncRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", syncController.getStatus.bind(syncController));
  app.post("/push", syncController.push.bind(syncController));
  app.get("/pull", syncController.pull.bind(syncController));
};
