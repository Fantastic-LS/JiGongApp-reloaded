import type { FastifyReply, FastifyRequest } from "fastify";
import {
  batchCreateWorkLogsSchema,
  createWorkLogSchema,
  deleteWorkLogSchema,
  updateWorkLogSchema,
  workLogAuditListFilterSchema,
  workLogListFilterSchema
} from "@worklog/shared";

import { ApiError, sendApiError } from "../_shared/apiErrors.js";
import { requireAuthenticatedUser } from "../_shared/authContext.js";
import { workLogsService, type WorkLogsService } from "./service.js";

function parseWorkLogId(params: unknown): string {
  if (
    params &&
    typeof params === "object" &&
    "workLogId" in params &&
    typeof params.workLogId === "string" &&
    params.workLogId
  ) {
    return params.workLogId;
  }

  throw new ApiError(400, "VALIDATION_ERROR", "Work log id is required");
}

export class WorkLogsController {
  constructor(private readonly service: WorkLogsService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await this.service.getStatus());
  }

  async listWorkLogs(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const filter = workLogListFilterSchema.parse(request.query);
      await reply.send(await this.service.listWorkLogs(currentUser, filter));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async createWorkLog(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = createWorkLogSchema.parse(request.body);
      await reply.status(201).send(await this.service.createWorkLog(currentUser, payload));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async createBatchWorkLogs(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = batchCreateWorkLogsSchema.parse(request.body);
      const result = await this.service.createBatchWorkLogs(currentUser, payload);
      await reply.status(201).send(result);
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async listAuditEvents(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const filter = workLogAuditListFilterSchema.parse(request.query);
      await reply.send(await this.service.listAuditEvents(currentUser, filter));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async getWorkLogDetail(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const workLogId = parseWorkLogId(request.params);
      await reply.send(await this.service.getWorkLogDetail(currentUser, workLogId));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async updateWorkLog(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const workLogId = parseWorkLogId(request.params);
      const payload = updateWorkLogSchema.parse(request.body);
      await reply.send(
        await this.service.updateWorkLog(currentUser, workLogId, payload)
      );
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async deleteWorkLog(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const workLogId = parseWorkLogId(request.params);
      const payload = deleteWorkLogSchema.parse(request.body);
      await reply.send(
        await this.service.deleteWorkLog(
          currentUser,
          workLogId,
          payload.correctionReason
        )
      );
    } catch (error) {
      await sendApiError(reply, error);
    }
  }
}

export const workLogsController = new WorkLogsController(workLogsService);
