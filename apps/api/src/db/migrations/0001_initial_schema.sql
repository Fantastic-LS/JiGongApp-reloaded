DO $$ BEGIN
  CREATE TYPE role AS ENUM ('MAIN_BOSS', 'DEPUTY_BOSS', 'TEAM_LEADER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE work_unit AS ENUM ('HALF_DAY', 'FULL_DAY', 'OVERTIME_HALF_DAY');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE invitation_status AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE sync_status AS ENUM ('LOCAL_ONLY', 'PENDING', 'SYNCED', 'FAILED', 'CONFLICT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE sync_entity_type AS ENUM (
    'users', 'companies', 'company_members', 'invitations', 'workers', 'work_logs', 'backup_metadata'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE sync_operation_type AS ENUM ('CREATE', 'UPDATE', 'DELETE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY NOT NULL,
  phone varchar(32) NOT NULL,
  display_name text,
  password_hash text NOT NULL,
  password_changed_at timestamptz,
  session_version integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS users_phone_idx ON users(phone);

CREATE TABLE IF NOT EXISTS sms_verification_codes (
  id text PRIMARY KEY NOT NULL,
  phone varchar(32) NOT NULL,
  code_hash text NOT NULL,
  purpose text NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  request_ip text,
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sms_codes_phone_purpose_idx
  ON sms_verification_codes(phone, purpose);
CREATE INDEX IF NOT EXISTS sms_codes_expires_at_idx
  ON sms_verification_codes(expires_at);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id text PRIMARY KEY NOT NULL,
  user_id text NOT NULL REFERENCES users(id),
  token_hash text NOT NULL,
  session_version integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS auth_sessions_token_hash_idx ON auth_sessions(token_hash);
CREATE INDEX IF NOT EXISTS auth_sessions_user_id_idx ON auth_sessions(user_id);

CREATE TABLE IF NOT EXISTS auth_login_failures (
  phone varchar(32) PRIMARY KEY NOT NULL,
  count integer NOT NULL,
  first_failed_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS companies (
  id text PRIMARY KEY NOT NULL,
  name text NOT NULL,
  owner_user_id text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  server_version integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS companies_owner_user_id_idx ON companies(owner_user_id);

CREATE TABLE IF NOT EXISTS company_members (
  id text PRIMARY KEY NOT NULL,
  company_id text NOT NULL REFERENCES companies(id),
  user_id text NOT NULL REFERENCES users(id),
  role role NOT NULL,
  joined_at timestamptz NOT NULL,
  removed_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  server_version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS company_members_company_user_idx
  ON company_members(company_id, user_id);
CREATE INDEX IF NOT EXISTS company_members_role_idx ON company_members(company_id, role);

CREATE TABLE IF NOT EXISTS invitations (
  id text PRIMARY KEY NOT NULL,
  company_id text NOT NULL REFERENCES companies(id),
  phone varchar(32) NOT NULL,
  role role NOT NULL,
  status invitation_status NOT NULL,
  invited_by_user_id text NOT NULL REFERENCES users(id),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  server_version integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS invitations_company_phone_idx ON invitations(company_id, phone);
CREATE INDEX IF NOT EXISTS invitations_status_idx ON invitations(status);

CREATE TABLE IF NOT EXISTS workers (
  id text PRIMARY KEY NOT NULL,
  company_id text NOT NULL REFERENCES companies(id),
  name text NOT NULL,
  phone varchar(32),
  owner_member_id text REFERENCES company_members(id),
  remark text,
  created_by text NOT NULL REFERENCES users(id),
  updated_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  server_version integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS workers_company_idx ON workers(company_id);
CREATE INDEX IF NOT EXISTS workers_owner_member_idx ON workers(owner_member_id);
CREATE INDEX IF NOT EXISTS workers_updated_at_idx ON workers(updated_at);

CREATE TABLE IF NOT EXISTS work_logs (
  id text PRIMARY KEY NOT NULL,
  company_id text NOT NULL REFERENCES companies(id),
  worker_id text NOT NULL REFERENCES workers(id),
  work_date date NOT NULL,
  work_unit work_unit NOT NULL,
  remark text,
  created_by text NOT NULL REFERENCES users(id),
  updated_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  server_version integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS work_logs_company_date_idx ON work_logs(company_id, work_date);
CREATE INDEX IF NOT EXISTS work_logs_worker_date_idx ON work_logs(worker_id, work_date);
CREATE INDEX IF NOT EXISTS work_logs_updated_at_idx ON work_logs(updated_at);

CREATE TABLE IF NOT EXISTS sync_operations (
  id text PRIMARY KEY NOT NULL,
  client_mutation_id text NOT NULL,
  company_id text REFERENCES companies(id),
  user_id text NOT NULL REFERENCES users(id),
  entity_type sync_entity_type NOT NULL,
  entity_id text NOT NULL,
  operation sync_operation_type NOT NULL,
  payload jsonb NOT NULL,
  base_server_version integer,
  status sync_status NOT NULL,
  error_message text,
  result_payload jsonb,
  processed_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS sync_operations_client_mutation_idx
  ON sync_operations(client_mutation_id);
CREATE INDEX IF NOT EXISTS sync_operations_status_created_at_idx
  ON sync_operations(status, created_at);
CREATE INDEX IF NOT EXISTS sync_operations_entity_idx
  ON sync_operations(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS sync_conflicts (
  id text PRIMARY KEY NOT NULL,
  company_id text REFERENCES companies(id),
  user_id text NOT NULL REFERENCES users(id),
  entity_type sync_entity_type NOT NULL,
  entity_id text NOT NULL,
  local_payload jsonb NOT NULL,
  server_payload jsonb NOT NULL,
  base_server_version integer,
  server_version integer,
  reason text NOT NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sync_conflicts_unresolved_idx ON sync_conflicts(resolved_at);
CREATE INDEX IF NOT EXISTS sync_conflicts_entity_idx ON sync_conflicts(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS backup_metadata (
  id text PRIMARY KEY NOT NULL,
  company_id text REFERENCES companies(id),
  backup_version integer NOT NULL,
  storage_key text,
  created_by text REFERENCES users(id),
  created_at timestamptz NOT NULL,
  entity_counts jsonb NOT NULL,
  includes_pending_sync boolean NOT NULL DEFAULT false,
  restore_status text
);
CREATE INDEX IF NOT EXISTS backup_metadata_company_created_at_idx
  ON backup_metadata(company_id, created_at);
