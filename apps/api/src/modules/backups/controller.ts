import { createModuleController } from "../_shared/moduleFactory.js";
import { backupsService } from "./service.js";

export const backupsController = createModuleController(backupsService);
