import { createModuleService } from "../_shared/moduleFactory.js";
import { exportsRepository } from "./repository.js";

export const exportsService = createModuleService(exportsRepository);
