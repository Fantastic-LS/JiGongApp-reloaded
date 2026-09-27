/* eslint-disable no-undef, @typescript-eslint/no-require-imports */

const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, "../..")];

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Keep Metro aliases aligned with the mobile tsconfig paths.
  if (moduleName.startsWith("@/")) {
    return context.resolveRequest(
      context,
      path.resolve(__dirname, "src", moduleName.slice(2)),
      platform
    );
  }

  if (moduleName === "@worklog/shared") {
    return context.resolveRequest(
      context,
      path.resolve(__dirname, "../../packages/shared/src/index.ts"),
      platform
    );
  }

  // Shared TypeScript uses NodeNext-compatible .js specifiers before compilation.
  if (moduleName.startsWith(".") && moduleName.endsWith(".js")) {
    try {
      return context.resolveRequest(context, moduleName, platform);
    } catch {
      return context.resolveRequest(context, moduleName.slice(0, -3), platform);
    }
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
