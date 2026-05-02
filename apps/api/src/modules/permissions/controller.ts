import type { FastifyReply, FastifyRequest } from "fastify";

import { requireAuthenticatedUser } from "../_shared/authContext.js";
import { sendApiError } from "../_shared/apiErrors.js";
import { permissionsService, type PermissionsService } from "./service.js";

type CurrentPermissionsQuery = {
  companyId?: string;
};

export class PermissionsController {
  constructor(private readonly service: PermissionsService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await this.service.getStatus());
  }

  async getCurrentPermissions(
    request: FastifyRequest<{ Querystring: CurrentPermissionsQuery }>,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const companyId = request.query.companyId;

      if (!companyId) {
        await reply.status(400).send({
          success: false,
          code: "VALIDATION_ERROR",
          message: "companyId 必填"
        });
        return;
      }

      await reply.send(
        await this.service.getCurrentPermissions(currentUser, companyId)
      );
    } catch (error) {
      await sendApiError(reply, error);
    }
  }
}

export const permissionsController = new PermissionsController(permissionsService);
