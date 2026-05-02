import { createApiModule } from "../_shared/moduleFactory.js";
import { authModuleDefinition } from "./definition.js";
import { authRoutes } from "./routes.js";

export const authModule = createApiModule(authModuleDefinition, authRoutes);
