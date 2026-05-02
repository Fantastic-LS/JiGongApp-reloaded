import { createModuleService } from "../_shared/moduleFactory.js";
import { backupsRepository } from "./repository.js";

export const backupsService = createModuleService(backupsRepository);
