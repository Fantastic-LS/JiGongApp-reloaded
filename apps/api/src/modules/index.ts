import { authModule } from "./auth/index.js";
import { backupsModule } from "./backups/index.js";
import { companiesModule } from "./companies/index.js";
import { exportsModule } from "./exports/index.js";
import { invitationsModule } from "./invitations/index.js";
import { membersModule } from "./members/index.js";
import { permissionsModule } from "./permissions/index.js";
import { statisticsModule } from "./statistics/index.js";
import { syncModule } from "./sync/index.js";
import { usersModule } from "./users/index.js";
import { workersModule } from "./workers/index.js";
import { workLogsModule } from "./work-logs/index.js";

export const apiModules = [
  authModule,
  usersModule,
  companiesModule,
  invitationsModule,
  membersModule,
  permissionsModule,
  workersModule,
  workLogsModule,
  statisticsModule,
  exportsModule,
  backupsModule,
  syncModule
] as const;
