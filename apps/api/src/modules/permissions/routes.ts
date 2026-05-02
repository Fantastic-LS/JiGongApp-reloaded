import type { FastifyPluginAsync } from "fastify";

import { permissionsController } from "./controller.js";

export const permissionsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", permissionsController.getStatus.bind(permissionsController));
  app.get(
    "/current",
    permissionsController.getCurrentPermissions.bind(permissionsController)
  );
};
