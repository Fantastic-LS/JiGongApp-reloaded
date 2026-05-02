import { createApiModule } from "../_shared/moduleFactory.js";
import { workLogsModuleDefinition } from "./definition.js";
import { workLogsRoutes } from "./routes.js";

export const workLogsModule = createApiModule(
  workLogsModuleDefinition,
  workLogsRoutes
);
