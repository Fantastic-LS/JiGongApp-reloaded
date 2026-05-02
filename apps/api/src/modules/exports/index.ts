import { createApiModule } from "../_shared/moduleFactory.js";
import { exportsModuleDefinition } from "./definition.js";
import { exportsRoutes } from "./routes.js";

export const exportsModule = createApiModule(exportsModuleDefinition, exportsRoutes);
