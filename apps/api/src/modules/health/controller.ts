import type { FastifyReply, FastifyRequest } from "fastify";

import { healthService } from "./service.js";

export const healthController = {
  async getHealth(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.send(await healthService.getHealth());
  }
};
