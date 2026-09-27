import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren
} from "react";
import type {
  CreateCompanyInput,
  InviteMemberInput,
  UpdateMemberRoleInput
} from "@worklog/shared";

import { useAuthSession } from "@/features/auth/AuthSessionContext";
import { isSessionInvalidationError } from "@/features/auth/sessionInvalidation";

import { companyApi } from "./companyApi";
import type {
  Company,
  CompanyMember,
  Invitation,
  RoleCapabilities
} from "./types";

type CompanyAccessStatus = "idle" | "loading" | "ready" | "error";

type CompanyAccessContextValue = {
  status: CompanyAccessStatus;
  company: Company | null;
  currentMember: CompanyMember | null;
  members: CompanyMember[];
  pendingInvitations: Invitation[];
  companyInvitations: Invitation[];
  capabilities: RoleCapabilities | null;
  errorMessage: string | null;
  refreshCompanyAccess(): Promise<void>;
  createCompany(input: CreateCompanyInput): Promise<void>;
  inviteMember(input: InviteMemberInput): Promise<void>;
  acceptInvitation(invitationId: string): Promise<void>;
  updateMemberRole(memberId: string, input: UpdateMemberRoleInput): Promise<void>;
  removeMember(memberId: string): Promise<void>;
};

const CompanyAccessContext = createContext<CompanyAccessContextValue | null>(null);

export function CompanyAccessProvider({ children }: PropsWithChildren) {
  const auth = useAuthSession();
  const [status, setStatus] = useState<CompanyAccessStatus>("idle");
  const [company, setCompany] = useState<Company | null>(null);
  const [currentMember, setCurrentMember] = useState<CompanyMember | null>(null);
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<Invitation[]>([]);
  const [companyInvitations, setCompanyInvitations] = useState<Invitation[]>([]);
  const [capabilities, setCapabilities] = useState<RoleCapabilities | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearCompanyAccess = useCallback(() => {
    setCompany(null);
    setCurrentMember(null);
    setMembers([]);
    setPendingInvitations([]);
    setCompanyInvitations([]);
    setCapabilities(null);
    setErrorMessage(null);
    setStatus("idle");
  }, []);

  const refreshCompanyAccess = useCallback(async () => {
    if (auth.status !== "authenticated" || !auth.token) {
      clearCompanyAccess();
      return;
    }

    setStatus("loading");
    setErrorMessage(null);

    try {
      const [context, pending] = await Promise.all([
        companyApi.getCurrentCompany(auth.token),
        companyApi.listPendingInvitations(auth.token)
      ]);

      setCompany(context.company);
      setCurrentMember(context.member);
      setPendingInvitations(pending);

      if (!context.company) {
        setMembers([]);
        setCompanyInvitations([]);
        setCapabilities(null);
        setStatus("ready");
        return;
      }

      const [nextMembers, nextInvitations, permissions] = await Promise.all([
        companyApi.listMembers(auth.token, context.company.id),
        companyApi.listCompanyInvitations(auth.token, context.company.id),
        companyApi.getCurrentPermissions(auth.token, context.company.id)
      ]);

      setMembers(nextMembers);
      setCompanyInvitations(nextInvitations);
      setCapabilities(permissions.capabilities);
      setStatus("ready");
    } catch (error) {
      if (isSessionInvalidationError(error)) {
        clearCompanyAccess();
        await auth.invalidateSession();
        return;
      }

      setErrorMessage(error instanceof Error ? error.message : "公司协作信息加载失败");
      setStatus("error");
    }
  }, [auth, clearCompanyAccess]);

  const runAuthenticatedAction = useCallback(
    async (action: (token: string) => Promise<void>) => {
      if (!auth.token) {
        throw new Error("登录状态已失效，请重新登录");
      }

      try {
        await action(auth.token);
      } catch (error) {
        if (isSessionInvalidationError(error)) {
          clearCompanyAccess();
          await auth.invalidateSession();
        }

        throw error;
      }
    },
    [auth, clearCompanyAccess]
  );

  useEffect(() => {
    void refreshCompanyAccess();
  }, [refreshCompanyAccess]);

  const value = useMemo<CompanyAccessContextValue>(
    () => ({
      status,
      company,
      currentMember,
      members,
      pendingInvitations,
      companyInvitations,
      capabilities,
      errorMessage,
      refreshCompanyAccess,
      async createCompany(input) {
        await runAuthenticatedAction(async (token) => {
          await companyApi.createCompany(token, input);
        });
        await refreshCompanyAccess();
      },
      async inviteMember(input) {
        await runAuthenticatedAction(async (token) => {
          await companyApi.inviteMember(token, input);
        });
        await refreshCompanyAccess();
      },
      async acceptInvitation(invitationId) {
        await runAuthenticatedAction(async (token) => {
          await companyApi.acceptInvitation(token, invitationId);
        });
        await refreshCompanyAccess();
      },
      async updateMemberRole(memberId, input) {
        await runAuthenticatedAction(async (token) => {
          await companyApi.updateMemberRole(token, memberId, input);
        });
        await refreshCompanyAccess();
      },
      async removeMember(memberId) {
        await runAuthenticatedAction(async (token) => {
          await companyApi.removeMember(token, memberId);
        });
        await refreshCompanyAccess();
      }
    }),
    [
      auth.token,
      capabilities,
      company,
      companyInvitations,
      currentMember,
      errorMessage,
      members,
      pendingInvitations,
      refreshCompanyAccess,
      runAuthenticatedAction,
      status
    ]
  );

  return (
    <CompanyAccessContext.Provider value={value}>
      {children}
    </CompanyAccessContext.Provider>
  );
}

export function useCompanyAccess(): CompanyAccessContextValue {
  const value = useContext(CompanyAccessContext);

  if (!value) {
    throw new Error("useCompanyAccess must be used inside CompanyAccessProvider");
  }

  return value;
}
