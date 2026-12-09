CREATE TABLE quality_element_type (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    check_schema_id bigint NOT NULL,
    check_profile_id bigint NOT NULL,
    name varchar(100) NOT NULL,
    name_key varchar(200) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    created_by varchar(30) NOT NULL,
    updated_by varchar(30) NOT NULL,
    version bigint NOT NULL DEFAULT 0,
    CONSTRAINT fk_quality_element_type_profile_schema FOREIGN KEY (check_profile_id, check_schema_id)
        REFERENCES check_profile (id, check_schema_id) ON DELETE RESTRICT,
    CONSTRAINT uq_quality_element_type_profile_name UNIQUE (check_profile_id, name_key),
    CONSTRAINT uq_quality_element_type_id_profile UNIQUE (id, check_profile_id)
);

CREATE INDEX ix_quality_element_type_check_schema_id ON quality_element_type (check_schema_id);
CREATE INDEX ix_quality_element_type_check_profile_id ON quality_element_type (check_profile_id);
