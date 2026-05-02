import { createApiModule } from "../_shared/moduleFactory.js";
import { statisticsModuleDefinition } from "./definition.js";
import { statisticsRoutes } from "./routes.js";

export const statisticsModule = createApiModule(
  statisticsModuleDefinition,
  statisticsRoutes
);
