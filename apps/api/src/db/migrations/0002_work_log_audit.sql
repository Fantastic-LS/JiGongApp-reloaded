DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM work_logs
    WHERE deleted_at IS NULL
    GROUP BY worker_id, work_date
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Active duplicate worker/date work logs exist; resolve them before applying the unique index';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS work_logs_worker_date_active_idx
  ON work_logs(worker_id, work_date)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS work_log_audit_events (
  id text PRIMARY KEY NOT NULL,
  company_id text NOT NULL REFERENCES companies(id),
  work_log_id text NOT NULL REFERENCES work_logs(id),
  batch_id text,
  operator_id text NOT NULL REFERENCES users(id),
  target_worker_id text NOT NULL REFERENCES workers(id),
  work_date date NOT NULL,
  operation_type text NOT NULL CHECK (operation_type IN ('CREATE', 'UPDATE', 'DELETE')),
  before_value jsonb,
  after_value jsonb,
  reason text,
  created_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS work_log_audit_company_date_idx
  ON work_log_audit_events(company_id, work_date);
CREATE INDEX IF NOT EXISTS work_log_audit_worker_date_idx
  ON work_log_audit_events(target_worker_id, work_date);
CREATE INDEX IF NOT EXISTS work_log_audit_batch_idx
  ON work_log_audit_events(batch_id);
