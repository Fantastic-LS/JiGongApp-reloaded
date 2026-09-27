import type { FastifyPluginAsync } from "fastify";

import { statisticsController } from "./controller.js";

export const statisticsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", statisticsController.getStatus.bind(statisticsController));
  app.get("/dashboard", statisticsController.getDashboard.bind(statisticsController));
  app.get(
    "/monthly-summary",
    statisticsController.getMonthlySummary.bind(statisticsController)
  );
  app.get(
    "/workers/:workerId",
    statisticsController.getWorkerStatistics.bind(statisticsController)
  );
};
