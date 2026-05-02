import { createApiModule } from "../_shared/moduleFactory.js";
import { backupsModuleDefinition } from "./definition.js";
import { backupsRoutes } from "./routes.js";

export const backupsModule = createApiModule(backupsModuleDefinition, backupsRoutes);
