import type { InvitationStatus, Role } from "@worklog/shared";

export type Company = {
  id: string;
  name: string;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
};

export type CompanyMember = {
  id: string;
  companyId: string;
  userId: string;
  phone: string;
  role: Role;
  joinedAt: string;
};

export type Invitation = {
  id: string;
  companyId: string;
  companyName: string;
  phone: string;
  role: Exclude<Role, "MAIN_BOSS">;
  status: InvitationStatus;
  invitedByUserId: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
};

export type RoleCapabilities = {
  canInviteMember: boolean;
  canManageMember: boolean;
  canRemoveMember: boolean;
  canCreateWorker: boolean;
  canDeleteWorker: boolean;
  canAssignWorker: boolean;
  canChangeWorkerOwner: boolean;
  canExportAllData: boolean;
  canPerformFullBackupRestore: boolean;
};

export type CompanyContextResponse = {
  company: Company | null;
  member: CompanyMember | null;
};

export type CreateCompanyResponse = {
  company: Company;
  member: CompanyMember;
};

export type CurrentPermissionsResponse = {
  company: Company;
  member: CompanyMember;
  capabilities: RoleCapabilities;
};

export type AcceptInvitationResponse = {
  invitation: Invitation;
  company: Company;
  member: CompanyMember;
};

export type CompanyApiError = {
  success: false;
  code: string;
  message: string;
};
