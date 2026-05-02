import { createModuleRoutes } from "../_shared/moduleFactory.js";
import { backupsController } from "./controller.js";

export const backupsRoutes = createModuleRoutes(backupsController);
