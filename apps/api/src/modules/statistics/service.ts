import { createModuleService } from "../_shared/moduleFactory.js";
import { statisticsRepository } from "./repository.js";

export const statisticsService = createModuleService(statisticsRepository);
