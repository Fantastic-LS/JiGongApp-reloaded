import { createApiModule } from "../_shared/moduleFactory.js";
import { syncModuleDefinition } from "./definition.js";
import { syncRoutes } from "./routes.js";

export const syncModule = createApiModule(syncModuleDefinition, syncRoutes);
