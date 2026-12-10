CREATE TABLE check_record (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    client_id bigint NOT NULL,
    public_id uuid NOT NULL,
    profile_release_id bigint NOT NULL,
    schema_release_id bigint NOT NULL,
    created_by varchar(30) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    state varchar(9) NOT NULL DEFAULT 'OPEN',
    completed_at timestamptz,
    CONSTRAINT uq_check_record_public_id UNIQUE (public_id),
    CONSTRAINT uq_check_record_id_profile_schema UNIQUE (id, profile_release_id, schema_release_id),
    CONSTRAINT fk_check_record_client FOREIGN KEY (client_id)
        REFERENCES client (id) ON DELETE RESTRICT,
    CONSTRAINT fk_check_record_profile_release FOREIGN KEY (profile_release_id, schema_release_id)
        REFERENCES profile_release (id, schema_release_id) ON DELETE RESTRICT,
    CONSTRAINT ck_check_record_state CHECK (state IN ('OPEN', 'COMPLETED')),
    CONSTRAINT ck_check_record_completed_at CHECK ((state = 'COMPLETED') = (completed_at IS NOT NULL))
);

CREATE INDEX ix_check_record_client_created_at ON check_record (client_id, created_at DESC);
CREATE INDEX ix_check_record_profile_release_id ON check_record (profile_release_id);
CREATE INDEX ix_check_record_schema_release_id ON check_record (schema_release_id);
