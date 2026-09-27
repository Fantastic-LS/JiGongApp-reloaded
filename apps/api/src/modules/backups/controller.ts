import type { FastifyReply, FastifyRequest } from "fastify";
import {
  backupExportRequestSchema,
  backupPreviewRequestSchema,
  backupRestoreRequestSchema
} from "@worklog/shared";

import { sendApiError } from "../_shared/apiErrors.js";
import { requireAuthenticatedUser } from "../_shared/authContext.js";
import { backupsService, type BackupsService } from "./service.js";

export class BackupsController {
  constructor(private readonly service: BackupsService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await this.service.getStatus());
  }

  async exportBackup(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = backupExportRequestSchema.parse(request.body);
      await reply.send(await this.service.exportBackup(currentUser, payload));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async previewBackup(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = backupPreviewRequestSchema.parse(request.body);
      await reply.send(await this.service.previewBackup(currentUser, payload));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async restoreBackup(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = backupRestoreRequestSchema.parse(request.body);
      await reply.send(await this.service.restoreBackup(currentUser, payload));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }
}

export const backupsController = new BackupsController(backupsService);
