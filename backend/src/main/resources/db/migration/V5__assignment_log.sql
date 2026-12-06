CREATE TABLE assignment_log (
    occurred_at timestamptz NOT NULL DEFAULT now(),
    actor_username varchar(30) NOT NULL,
    client_id bigint,
    client_name varchar(100) NOT NULL,
    target_username varchar(30) NOT NULL,
    role varchar(16) NOT NULL,
    action varchar(16) NOT NULL,
    outcome varchar(16) NOT NULL,
    reason varchar(64),
    CONSTRAINT ck_assignment_log_role CHECK (role IN ('MANAGER', 'INSPECTOR')),
    CONSTRAINT ck_assignment_log_action CHECK (action IN ('ASSIGN', 'REVOKE')),
    CONSTRAINT ck_assignment_log_outcome CHECK (outcome IN ('SUCCESS', 'DENIED', 'FAILED')),
    CONSTRAINT ck_assignment_log_reason CHECK (
        (outcome = 'SUCCESS' AND reason IS NULL)
        OR (outcome IN ('DENIED', 'FAILED') AND reason IS NOT NULL)
    )
);

CREATE INDEX ix_assignment_log_client_occurred_at ON assignment_log (client_id, occurred_at);
