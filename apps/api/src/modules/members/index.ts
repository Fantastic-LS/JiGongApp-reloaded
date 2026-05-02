import { createApiModule } from "../_shared/moduleFactory.js";
import { membersModuleDefinition } from "./definition.js";
import { membersRoutes } from "./routes.js";

export const membersModule = createApiModule(membersModuleDefinition, membersRoutes);
