import { createModuleController } from "../_shared/moduleFactory.js";
import { statisticsService } from "./service.js";

export const statisticsController = createModuleController(statisticsService);
