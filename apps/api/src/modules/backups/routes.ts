import type { FastifyPluginAsync } from "fastify";

import { backupsController } from "./controller.js";

export const backupsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", backupsController.getStatus.bind(backupsController));
  app.post("/export", backupsController.exportBackup.bind(backupsController));
  app.post("/preview", backupsController.previewBackup.bind(backupsController));
  app.post("/restore", backupsController.restoreBackup.bind(backupsController));
};
