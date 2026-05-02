import { createModuleRepository } from "../_shared/moduleFactory.js";
import { statisticsModuleDefinition } from "./definition.js";

export const statisticsRepository = createModuleRepository(statisticsModuleDefinition);
