import type { FastifyPluginAsync } from "fastify";

import { companiesController } from "./controller.js";

export const companiesRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", companiesController.getStatus.bind(companiesController));
  app.get("/current", companiesController.getCurrentCompany.bind(companiesController));
  app.post("/", companiesController.createCompany.bind(companiesController));
};
