import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const apiRoot = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@worklog/shared": resolve(apiRoot, "../../packages/shared/src/index.ts")
    }
  }
});
