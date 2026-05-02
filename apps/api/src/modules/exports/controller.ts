import { createModuleController } from "../_shared/moduleFactory.js";
import { exportsService } from "./service.js";

export const exportsController = createModuleController(exportsService);
