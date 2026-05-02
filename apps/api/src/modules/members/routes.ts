import type { FastifyPluginAsync } from "fastify";

import { membersController } from "./controller.js";

export const membersRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", membersController.getStatus.bind(membersController));
  app.get("/list", membersController.listMembers.bind(membersController));
  app.patch("/:memberId/role", membersController.updateMemberRole.bind(membersController));
  app.delete("/:memberId", membersController.removeMember.bind(membersController));
};
