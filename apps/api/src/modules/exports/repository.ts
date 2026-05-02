import { createModuleRepository } from "../_shared/moduleFactory.js";
import { exportsModuleDefinition } from "./definition.js";

export const exportsRepository = createModuleRepository(exportsModuleDefinition);
