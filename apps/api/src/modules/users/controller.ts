import { createModuleController } from "../_shared/moduleFactory.js";
import { usersService } from "./service.js";

export const usersController = createModuleController(usersService);
