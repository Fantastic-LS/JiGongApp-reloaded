import { createModuleRoutes } from "../_shared/moduleFactory.js";
import { exportsController } from "./controller.js";

export const exportsRoutes = createModuleRoutes(exportsController);
