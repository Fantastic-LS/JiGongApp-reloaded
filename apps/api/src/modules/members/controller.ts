import type { FastifyReply, FastifyRequest } from "fastify";
import { updateMemberRoleSchema } from "@worklog/shared";

import { requireAuthenticatedUser } from "../_shared/authContext.js";
import { sendApiError } from "../_shared/apiErrors.js";
import { membersService, type MembersService } from "./service.js";

type MemberParams = {
  memberId: string;
};

type ListMembersQuery = {
  companyId?: string;
};

export class MembersController {
  constructor(private readonly service: MembersService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await this.service.getStatus());
  }

  async listMembers(
    request: FastifyRequest<{ Querystring: ListMembersQuery }>,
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

      await reply.send(await this.service.listMembers(currentUser, companyId));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async updateMemberRole(
    request: FastifyRequest<{ Params: MemberParams }>,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = updateMemberRoleSchema.parse(request.body);
      await reply.send(
        await this.service.updateMemberRole(
          currentUser,
          request.params.memberId,
          payload
        )
      );
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async removeMember(
    request: FastifyRequest<{ Params: MemberParams }>,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      await reply.send(
        await this.service.removeMember(currentUser, request.params.memberId)
      );
    } catch (error) {
      await sendApiError(reply, error);
    }
  }
}

export const membersController = new MembersController(membersService);
