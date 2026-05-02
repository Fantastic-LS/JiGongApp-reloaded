import { createApiModule } from "../_shared/moduleFactory.js";
import { permissionsModuleDefinition } from "./definition.js";
import { permissionsRoutes } from "./routes.js";

export const permissionsModule = createApiModule(
  permissionsModuleDefinition,
  permissionsRoutes
);
