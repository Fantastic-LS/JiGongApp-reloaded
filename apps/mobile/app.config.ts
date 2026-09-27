import type { ExpoConfig } from "expo/config";

const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ?? "";
const isReleaseBuild =
  process.env.EAS_BUILD_PROFILE === "production" || process.env.NODE_ENV === "production";
const isLocalhostApi =
  apiBaseUrl.includes("127.0.0.1") || apiBaseUrl.includes("localhost");

if (isReleaseBuild) {
  if (!apiBaseUrl) {
    throw new Error(
      "EXPO_PUBLIC_API_BASE_URL is required for release builds. Do not ship a build without an explicit API base URL."
    );
  }

  if (isLocalhostApi) {
    throw new Error(
      "EXPO_PUBLIC_API_BASE_URL cannot point to localhost or 127.0.0.1 for release builds."
    );
  }
}

const config: ExpoConfig = {
  name: "Worklog",
  slug: "worklog",
  scheme: "worklog",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "light",
  runtimeVersion: {
    policy: "appVersion"
  },
  updates: {
    fallbackToCacheTimeout: 0
  },
  experiments: {
    typedRoutes: true
  },
  ios: {
    bundleIdentifier: "org.worklog.mobile",
    supportsTablet: false
  },
  android: {
    package: "org.worklog.mobile"
  },
  extra: {
    apiBaseUrl: apiBaseUrl || null
  }
};

export default config;
