import { createModuleRoutes } from "../_shared/moduleFactory.js";
import { statisticsController } from "./controller.js";

export const statisticsRoutes = createModuleRoutes(statisticsController);
