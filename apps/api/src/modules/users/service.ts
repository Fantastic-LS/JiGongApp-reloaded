import { createModuleService } from "../_shared/moduleFactory.js";
import { usersRepository } from "./repository.js";

export const usersService = createModuleService(usersRepository);
