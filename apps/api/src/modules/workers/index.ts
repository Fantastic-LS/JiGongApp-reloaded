import { createApiModule } from "../_shared/moduleFactory.js";
import { workersModuleDefinition } from "./definition.js";
import { workersRoutes } from "./routes.js";

export const workersModule = createApiModule(workersModuleDefinition, workersRoutes);
