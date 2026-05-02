import { createApiModule } from "../_shared/moduleFactory.js";
import { invitationsModuleDefinition } from "./definition.js";
import { invitationsRoutes } from "./routes.js";

export const invitationsModule = createApiModule(
  invitationsModuleDefinition,
  invitationsRoutes
);
