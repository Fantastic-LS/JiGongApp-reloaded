import type { FastifyReply, FastifyRequest } from "fastify";
import {
  monthlySummaryQuerySchema,
  statisticsDashboardQuerySchema,
  workerStatisticsQuerySchema
} from "@worklog/shared";

import { ApiError, sendApiError } from "../_shared/apiErrors.js";
import { requireAuthenticatedUser } from "../_shared/authContext.js";
import { statisticsService, type StatisticsService } from "./service.js";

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

export class StatisticsController {
  constructor(private readonly service: StatisticsService) {}

  async getStatus(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await this.service.getStatus());
  }

  async getDashboard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const query = statisticsDashboardQuerySchema.parse(request.query);
      await reply.send(await this.service.getDashboardOverview(currentUser, query));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async getWorkerStatistics(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const workerId = parseWorkerId(request.params);
      const query = workerStatisticsQuerySchema.parse(request.query);
      await reply.send(
        await this.service.getWorkerStatistics(currentUser, workerId, query)
      );
    } catch (error) {
      await sendApiError(reply, error);
    }
  }

  async getMonthlySummary(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const currentUser = await requireAuthenticatedUser(request);
      const query = monthlySummaryQuerySchema.parse(request.query);
      await reply.send(await this.service.getMonthlySummary(currentUser, query));
    } catch (error) {
      await sendApiError(reply, error);
    }
  }
}

export const statisticsController = new StatisticsController(statisticsService);
