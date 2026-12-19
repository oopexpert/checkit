ALTER TABLE assignment_log DROP CONSTRAINT ck_assignment_log_role;
ALTER TABLE assignment_log ADD CONSTRAINT ck_assignment_log_role
    CHECK (role IN ('MANAGER', 'INSPECTOR', 'ASSOCIATE'));
