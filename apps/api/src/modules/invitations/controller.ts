import type { FastifyReply, FastifyRequest } from "fastify";
import { inviteMemberSchema } from "@worklog/shared";

import { requireAuthenticatedUser } from "../_shared/authContext.js";
import { sendApiError } from "../_shared/apiErrors.js";
import { invitationsService, type InvitationsService } from "./service.js";

type InvitationParams = {
  invitationId: string;
};

type ListInvitationQuery = {
  companyId?: string;
};

export class InvitationsController {
  constructor(private readonly service: InvitationsService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await this.service.getStatus());
  }

  async listCompanyInvitations(
    request: FastifyRequest<{ Querystring: ListInvitationQuery }>,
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
        await this.service.listCompanyInvitations(currentUser, companyId)
      );
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async listPendingInvitations(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      await reply.send(await this.service.listPendingInvitations(currentUser));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async inviteMember(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = inviteMemberSchema.parse(request.body);
      await reply.status(201).send(await this.service.inviteMember(currentUser, payload));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async acceptInvitation(
    request: FastifyRequest<{ Params: InvitationParams }>,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      await reply.send(
        await this.service.acceptInvitation(currentUser, request.params.invitationId)
      );
    } catch (error) {
      await sendApiError(reply, error);
    }
  }
}

export const invitationsController = new InvitationsController(invitationsService);
