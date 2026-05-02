import { createModuleRepository } from "../_shared/moduleFactory.js";
import { membersModuleDefinition } from "./definition.js";

export const membersRepository = createModuleRepository(membersModuleDefinition);
