import type { FastifyReply, FastifyRequest } from "fastify";
import { syncPullQuerySchema, syncPushRequestSchema } from "@worklog/shared";

import { sendApiError } from "../_shared/apiErrors.js";
import { requireAuthenticatedUser } from "../_shared/authContext.js";
import { syncService, type SyncService } from "./service.js";

export class SyncController {
  constructor(private readonly service: SyncService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await this.service.getStatus());
  }

  async push(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = syncPushRequestSchema.parse(request.body);
      await reply.send(await this.service.push(currentUser, payload));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async pull(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const query = syncPullQuerySchema.parse(request.query);
      await reply.send(await this.service.pull(currentUser, query));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }
}

export const syncController = new SyncController(syncService);
