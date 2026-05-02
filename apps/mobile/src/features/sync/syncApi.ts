import type { SyncPullQueryInput, SyncPushRequestInput } from "@worklog/shared";

import type { SyncPullResponse, SyncPushResponse } from "./types";

const apiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://127.0.0.1:3000";

type SyncApiErrorBody = {
  code?: string;
  message?: string;
};

export class MobileSyncError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

function authHeaders(token: string): Record<string, string> {
  return {
    authorization: `Bearer ${token}`
  };
}

async function requestJson<TResponse>(
  path: string,
  options: RequestInit = {}
): Promise<TResponse> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...options.headers
    }
  });
  const body = (await response.json()) as TResponse | SyncApiErrorBody;

  if (!response.ok) {
    const errorBody = body as SyncApiErrorBody;
    throw new MobileSyncError(
      errorBody.code ?? "SYNC_REQUEST_FAILED",
      errorBody.message ?? "同步请求失败，请稍后重试"
    );
  }

  return body as TResponse;
}

export const syncApi = {
  push(token: string, input: SyncPushRequestInput): Promise<SyncPushResponse> {
    return requestJson("/api/sync/push", {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(input)
    });
  },

  pull(token: string, input: SyncPullQueryInput): Promise<SyncPullResponse> {
    const params = new URLSearchParams({
      companyId: input.companyId
    });

    if (input.since) {
      params.set("since", input.since);
    }

    return requestJson(`/api/sync/pull?${params.toString()}`, {
      headers: authHeaders(token)
    });
  }
};
