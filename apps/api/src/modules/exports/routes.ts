import type { FastifyPluginAsync } from "fastify";

import { exportsController } from "./controller.js";

export const exportsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", exportsController.getStatus.bind(exportsController));
  app.post("/work-logs", exportsController.exportWorkLogs.bind(exportsController));
};
