import { createModuleRepository } from "../_shared/moduleFactory.js";
import { permissionsModuleDefinition } from "./definition.js";

export const permissionsRepository = createModuleRepository(permissionsModuleDefinition);
