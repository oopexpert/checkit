CREATE TABLE check_unit_exclusion (
    check_id bigint NOT NULL,
    profile_release_id bigint NOT NULL,
    schema_release_id bigint NOT NULL,
    unit_id bigint NOT NULL,
    reason varchar(500) NOT NULL,
    CONSTRAINT pk_check_unit_exclusion PRIMARY KEY (check_id, unit_id),
    CONSTRAINT fk_check_unit_exclusion_check FOREIGN KEY (check_id, profile_release_id, schema_release_id)
        REFERENCES check_record (id, profile_release_id, schema_release_id) ON DELETE RESTRICT,
    CONSTRAINT fk_check_unit_exclusion_unit FOREIGN KEY (unit_id, schema_release_id)
        REFERENCES release_unit_under_test (id, schema_release_id) ON DELETE RESTRICT,
    CONSTRAINT ck_check_unit_exclusion_reason CHECK (length(btrim(reason)) BETWEEN 1 AND 500)
);

CREATE INDEX ix_check_unit_exclusion_check_id ON check_unit_exclusion (check_id);
CREATE INDEX ix_check_unit_exclusion_profile_release_id ON check_unit_exclusion (profile_release_id);
CREATE INDEX ix_check_unit_exclusion_schema_release_id ON check_unit_exclusion (schema_release_id);
CREATE INDEX ix_check_unit_exclusion_unit_id ON check_unit_exclusion (unit_id);
