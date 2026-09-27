import type { FastifyPluginAsync } from "fastify";

import { workLogsController } from "./controller.js";

export const workLogsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", workLogsController.getStatus.bind(workLogsController));
  app.get("/audit", workLogsController.listAuditEvents.bind(workLogsController));
  app.post("/batch", workLogsController.createBatchWorkLogs.bind(workLogsController));
  app.get("/list", workLogsController.listWorkLogs.bind(workLogsController));
  app.post("/", workLogsController.createWorkLog.bind(workLogsController));
  app.get("/:workLogId", workLogsController.getWorkLogDetail.bind(workLogsController));
  app.patch("/:workLogId", workLogsController.updateWorkLog.bind(workLogsController));
  app.delete("/:workLogId", workLogsController.deleteWorkLog.bind(workLogsController));
};
