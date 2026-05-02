import type { FastifyPluginAsync } from "fastify";

import { workersController } from "./controller.js";

export const workersRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", workersController.getStatus.bind(workersController));
  app.get("/list", workersController.listWorkers.bind(workersController));
  app.post("/", workersController.createWorker.bind(workersController));
  app.get("/:workerId", workersController.getWorkerDetail.bind(workersController));
  app.patch("/:workerId", workersController.updateWorker.bind(workersController));
  app.delete("/:workerId", workersController.deleteWorker.bind(workersController));
};
