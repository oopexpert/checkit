ALTER TABLE categorized_check_element_type
    ADD CONSTRAINT uq_cct_id_schema UNIQUE (id, check_schema_id);

CREATE TABLE quality_element (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    check_schema_id bigint NOT NULL,
    check_profile_id bigint NOT NULL,
    quality_element_type_id bigint NOT NULL,
    categorized_check_element_type_id bigint NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by varchar(30) NOT NULL,
    CONSTRAINT uq_quality_element_cell UNIQUE (check_profile_id, quality_element_type_id, categorized_check_element_type_id),
    CONSTRAINT fk_quality_element_profile_schema FOREIGN KEY (check_profile_id, check_schema_id)
        REFERENCES check_profile (id, check_schema_id) ON DELETE RESTRICT,
    CONSTRAINT fk_quality_element_type_profile FOREIGN KEY (quality_element_type_id, check_profile_id)
        REFERENCES quality_element_type (id, check_profile_id) ON DELETE RESTRICT,
    CONSTRAINT fk_quality_element_cct_schema FOREIGN KEY (categorized_check_element_type_id, check_schema_id)
        REFERENCES categorized_check_element_type (id, check_schema_id) ON DELETE RESTRICT
);

CREATE INDEX ix_quality_element_check_schema_id ON quality_element (check_schema_id);
CREATE INDEX ix_quality_element_check_profile_id ON quality_element (check_profile_id);
CREATE INDEX ix_quality_element_type_id ON quality_element (quality_element_type_id);
CREATE INDEX ix_quality_element_cct_id ON quality_element (categorized_check_element_type_id);
