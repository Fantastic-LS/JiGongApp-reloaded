import type {
  CreateCompanyInput,
  InviteMemberInput,
  UpdateMemberRoleInput
} from "@worklog/shared";

import type {
  AcceptInvitationResponse,
  CompanyApiError,
  CompanyContextResponse,
  CompanyMember,
  CreateCompanyResponse,
  CurrentPermissionsResponse,
  Invitation
} from "./types";

const apiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://127.0.0.1:3000";

export class MobileCompanyError extends Error {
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
  const body = (await response.json()) as TResponse | CompanyApiError;

  if (!response.ok) {
    const errorBody = body as CompanyApiError;
    throw new MobileCompanyError(
      errorBody.code ?? "REQUEST_FAILED",
      errorBody.message ?? "请求失败，请稍后再试"
    );
  }

  return body as TResponse;
}

export const companyApi = {
  getCurrentCompany(token: string): Promise<CompanyContextResponse> {
    return requestJson("/api/companies/current", {
      headers: authHeaders(token)
    });
  },

  createCompany(
    token: string,
    input: CreateCompanyInput
  ): Promise<CreateCompanyResponse> {
    return requestJson("/api/companies", {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(input)
    });
  },

  listPendingInvitations(token: string): Promise<Invitation[]> {
    return requestJson("/api/invitations/pending", {
      headers: authHeaders(token)
    });
  },

  listCompanyInvitations(token: string, companyId: string): Promise<Invitation[]> {
    return requestJson(`/api/invitations/list?companyId=${encodeURIComponent(companyId)}`, {
      headers: authHeaders(token)
    });
  },

  inviteMember(token: string, input: InviteMemberInput): Promise<Invitation> {
    return requestJson("/api/invitations", {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(input)
    });
  },

  acceptInvitation(
    token: string,
    invitationId: string
  ): Promise<AcceptInvitationResponse> {
    return requestJson(`/api/invitations/${invitationId}/accept`, {
      method: "POST",
      headers: authHeaders(token)
    });
  },

  listMembers(token: string, companyId: string): Promise<CompanyMember[]> {
    return requestJson(`/api/members/list?companyId=${encodeURIComponent(companyId)}`, {
      headers: authHeaders(token)
    });
  },

  updateMemberRole(
    token: string,
    memberId: string,
    input: UpdateMemberRoleInput
  ): Promise<CompanyMember> {
    return requestJson(`/api/members/${memberId}/role`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(input)
    });
  },

  removeMember(token: string, memberId: string): Promise<CompanyMember> {
    return requestJson(`/api/members/${memberId}`, {
      method: "DELETE",
      headers: authHeaders(token)
    });
  },

  getCurrentPermissions(
    token: string,
    companyId: string
  ): Promise<CurrentPermissionsResponse> {
    return requestJson(`/api/permissions/current?companyId=${encodeURIComponent(companyId)}`, {
      headers: authHeaders(token)
    });
  }
};
