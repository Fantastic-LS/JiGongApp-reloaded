import type { FastifyReply, FastifyRequest } from "fastify";
import { workLogExportRequestSchema } from "@worklog/shared";

import { sendApiError } from "../_shared/apiErrors.js";
import { requireAuthenticatedUser } from "../_shared/authContext.js";
import { exportsService, type ExportsService } from "./service.js";

export class ExportsController {
  constructor(private readonly service: ExportsService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await this.service.getStatus());
  }

  async exportWorkLogs(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = workLogExportRequestSchema.parse(request.body);
      await reply.send(await this.service.exportWorkLogs(currentUser, payload));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }
}

export const exportsController = new ExportsController(exportsService);
