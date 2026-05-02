import type { FastifyPluginAsync } from "fastify";

import { invitationsController } from "./controller.js";

export const invitationsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", invitationsController.getStatus.bind(invitationsController));
  app.get(
    "/list",
    invitationsController.listCompanyInvitations.bind(invitationsController)
  );
  app.get(
    "/pending",
    invitationsController.listPendingInvitations.bind(invitationsController)
  );
  app.post("/", invitationsController.inviteMember.bind(invitationsController));
  app.post(
    "/:invitationId/accept",
    invitationsController.acceptInvitation.bind(invitationsController)
  );
};
