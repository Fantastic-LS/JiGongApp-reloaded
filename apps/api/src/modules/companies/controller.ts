import type { FastifyReply, FastifyRequest } from "fastify";
import { createCompanySchema } from "@worklog/shared";

import { requireAuthenticatedUser } from "../_shared/authContext.js";
import { sendApiError } from "../_shared/apiErrors.js";
import { companiesService, type CompaniesService } from "./service.js";

export class CompaniesController {
  constructor(private readonly service: CompaniesService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await this.service.getStatus());
  }

  async getCurrentCompany(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      await reply.send(await this.service.getCurrentCompanyContext(currentUser));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async createCompany(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = createCompanySchema.parse(request.body);
      await reply.status(201).send(await this.service.createCompany(currentUser, payload));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }
}

export const companiesController = new CompaniesController(companiesService);
