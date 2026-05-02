import { createModuleRepository } from "../_shared/moduleFactory.js";
import { usersModuleDefinition } from "./definition.js";

export const usersRepository = createModuleRepository(usersModuleDefinition);
