import { createModuleRoutes } from "../_shared/moduleFactory.js";
import { usersController } from "./controller.js";

export const usersRoutes = createModuleRoutes(usersController);
