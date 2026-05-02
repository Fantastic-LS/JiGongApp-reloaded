import { createApiModule } from "../_shared/moduleFactory.js";
import { companiesModuleDefinition } from "./definition.js";
import { companiesRoutes } from "./routes.js";

export const companiesModule = createApiModule(
  companiesModuleDefinition,
  companiesRoutes
);
