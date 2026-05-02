import { createModuleRepository } from "../_shared/moduleFactory.js";
import { backupsModuleDefinition } from "./definition.js";

export const backupsRepository = createModuleRepository(backupsModuleDefinition);
