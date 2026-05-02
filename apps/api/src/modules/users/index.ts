import { createApiModule } from "../_shared/moduleFactory.js";
import { usersModuleDefinition } from "./definition.js";
import { usersRoutes } from "./routes.js";

export const usersModule = createApiModule(usersModuleDefinition, usersRoutes);
