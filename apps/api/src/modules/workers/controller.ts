import type { FastifyReply, FastifyRequest } from "fastify";
import {
  createWorkerSchema,
  updateWorkerSchema,
  workerListFilterSchema
} from "@worklog/shared";

import { ApiError, sendApiError } from "../_shared/apiErrors.js";
import { requireAuthenticatedUser } from "../_shared/authContext.js";
import { workersService, type WorkersService } from "./service.js";

function parseWorkerId(params: unknown): string {
  if (
    params &&
    typeof params === "object" &&
    "workerId" in params &&
    typeof params.workerId === "string" &&
    params.workerId
  ) {
    return params.workerId;
  }

  throw new ApiError(400, "VALIDATION_ERROR", "Worker id is required");
}

function parseDateRange(query: unknown): { startDate?: string; endDate?: string } {
  const range: { startDate?: string; endDate?: string } = {};

  if (!query || typeof query !== "object") {
    return range;
  }

  if ("startDate" in query && query.startDate !== undefined) {
    if (
      typeof query.startDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(query.startDate)
    ) {
      throw new ApiError(400, "VALIDATION_ERROR", "Invalid startDate");
    }

    range.startDate = query.startDate;
  }

  if ("endDate" in query && query.endDate !== undefined) {
    if (
      typeof query.endDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(query.endDate)
    ) {
      throw new ApiError(400, "VALIDATION_ERROR", "Invalid endDate");
    }

    range.endDate = query.endDate;
  }

  if (range.startDate && range.endDate && range.startDate > range.endDate) {
    throw new ApiError(400, "VALIDATION_ERROR", "startDate cannot be later than endDate");
  }

  return range;
}

export class WorkersController {
  constructor(private readonly service: WorkersService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await this.service.getStatus());
  }

  async listWorkers(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const filter = workerListFilterSchema.parse(request.query);
      await reply.send(await this.service.listWorkers(currentUser, filter));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async createWorker(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const payload = createWorkerSchema.parse(request.body);
      await reply.status(201).send(await this.service.createWorker(currentUser, payload));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async getWorkerDetail(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const workerId = parseWorkerId(request.params);
      const range = parseDateRange(request.query);
      await reply.send(
        await this.service.getWorkerDetail(currentUser, workerId, range)
      );
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async updateWorker(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const workerId = parseWorkerId(request.params);
      const payload = updateWorkerSchema.parse(request.body);
      await reply.send(
        await this.service.updateWorker(currentUser, workerId, payload)
      );
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async deleteWorker(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const workerId = parseWorkerId(request.params);
      await reply.send(await this.service.deleteWorker(currentUser, workerId));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }
}

export const workersController = new WorkersController(workersService);
