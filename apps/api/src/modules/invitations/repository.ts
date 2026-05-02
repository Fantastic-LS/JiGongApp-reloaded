import { createModuleRepository } from "../_shared/moduleFactory.js";
import { invitationsModuleDefinition } from "./definition.js";

export const invitationsRepository = createModuleRepository(invitationsModuleDefinition);
