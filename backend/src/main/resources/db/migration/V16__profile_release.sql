CREATE TABLE profile_release (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    check_schema_id bigint NOT NULL,
    schema_release_id bigint NOT NULL,
    origin_profile_id bigint NOT NULL,
    release_number integer NOT NULL CONSTRAINT ck_profile_release_number CHECK (release_number >= 1),
    name varchar(100) NOT NULL,
    content_digest char(64) NOT NULL,
    released_at timestamptz NOT NULL DEFAULT now(),
    released_by varchar(30) NOT NULL,
    CONSTRAINT uq_profile_release_number UNIQUE (origin_profile_id, release_number),
    CONSTRAINT uq_profile_release_id_schema_release UNIQUE (id, schema_release_id),
    CONSTRAINT fk_profile_release_schema FOREIGN KEY (schema_release_id, check_schema_id)
        REFERENCES schema_release (id, check_schema_id) ON DELETE RESTRICT
);

CREATE TABLE release_quality_element_type (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    profile_release_id bigint NOT NULL,
    origin_id bigint NOT NULL,
    name varchar(100) NOT NULL,
    CONSTRAINT uq_release_quality_element_type_origin UNIQUE (profile_release_id, origin_id),
    CONSTRAINT uq_release_quality_element_type_id_profile_release UNIQUE (id, profile_release_id),
    CONSTRAINT fk_release_quality_element_type_profile_release FOREIGN KEY (profile_release_id)
        REFERENCES profile_release (id) ON DELETE RESTRICT
);

CREATE TABLE release_quality_element (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    profile_release_id bigint NOT NULL,
    schema_release_id bigint NOT NULL,
    origin_id bigint NOT NULL,
    quality_element_type_id bigint NOT NULL,
    categorized_check_element_type_id bigint NOT NULL,
    CONSTRAINT uq_release_quality_element_origin UNIQUE (profile_release_id, origin_id),
    CONSTRAINT fk_release_quality_element_profile_schema FOREIGN KEY (profile_release_id, schema_release_id)
        REFERENCES profile_release (id, schema_release_id) ON DELETE RESTRICT,
    CONSTRAINT fk_release_quality_element_type_profile FOREIGN KEY (quality_element_type_id, profile_release_id)
        REFERENCES release_quality_element_type (id, profile_release_id) ON DELETE RESTRICT,
    CONSTRAINT fk_release_quality_element_cct_schema FOREIGN KEY (categorized_check_element_type_id, schema_release_id)
        REFERENCES release_categorized_check_element_type (id, schema_release_id) ON DELETE RESTRICT
);

CREATE INDEX ix_profile_release_check_schema_id ON profile_release (check_schema_id);
CREATE INDEX ix_profile_release_schema_release_id ON profile_release (schema_release_id);
CREATE INDEX ix_release_quality_element_type_profile_release_id ON release_quality_element_type (profile_release_id);
CREATE INDEX ix_release_quality_element_profile_release_id ON release_quality_element (profile_release_id);
CREATE INDEX ix_release_quality_element_schema_release_id ON release_quality_element (schema_release_id);
CREATE INDEX ix_release_quality_element_type_id ON release_quality_element (quality_element_type_id);
CREATE INDEX ix_release_quality_element_cct_id ON release_quality_element (categorized_check_element_type_id);
