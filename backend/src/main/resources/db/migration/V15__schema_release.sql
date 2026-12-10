CREATE TABLE schema_release (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    check_schema_id bigint NOT NULL,
    content_digest char(64) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by varchar(30) NOT NULL,
    CONSTRAINT uq_schema_release_digest UNIQUE (check_schema_id, content_digest),
    CONSTRAINT uq_schema_release_id_schema UNIQUE (id, check_schema_id),
    CONSTRAINT fk_schema_release_check_schema FOREIGN KEY (check_schema_id)
        REFERENCES check_schema (id) ON DELETE RESTRICT
);

CREATE TABLE release_category (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    schema_release_id bigint NOT NULL,
    origin_id bigint NOT NULL,
    name varchar(100) NOT NULL,
    CONSTRAINT uq_release_category_origin UNIQUE (schema_release_id, origin_id),
    CONSTRAINT uq_release_category_id_schema_release UNIQUE (id, schema_release_id),
    CONSTRAINT fk_release_category_schema_release FOREIGN KEY (schema_release_id)
        REFERENCES schema_release (id) ON DELETE RESTRICT
);

CREATE TABLE release_check_element_type (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    schema_release_id bigint NOT NULL,
    origin_id bigint NOT NULL,
    name varchar(100) NOT NULL,
    unit varchar(20),
    CONSTRAINT uq_release_check_element_type_origin UNIQUE (schema_release_id, origin_id),
    CONSTRAINT uq_release_check_element_type_id_schema_release UNIQUE (id, schema_release_id),
    CONSTRAINT fk_release_check_element_type_schema_release FOREIGN KEY (schema_release_id)
        REFERENCES schema_release (id) ON DELETE RESTRICT
);

CREATE TABLE release_categorized_check_element_type (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    schema_release_id bigint NOT NULL,
    origin_id bigint NOT NULL,
    category_id bigint NOT NULL,
    check_element_type_id bigint NOT NULL,
    importance smallint NOT NULL,
    CONSTRAINT uq_release_cct_origin UNIQUE (schema_release_id, origin_id),
    CONSTRAINT uq_release_cct_id_schema_release UNIQUE (id, schema_release_id),
    CONSTRAINT fk_release_cct_schema_release FOREIGN KEY (schema_release_id)
        REFERENCES schema_release (id) ON DELETE RESTRICT,
    CONSTRAINT fk_release_cct_category FOREIGN KEY (category_id, schema_release_id)
        REFERENCES release_category (id, schema_release_id) ON DELETE RESTRICT,
    CONSTRAINT fk_release_cct_check_element_type FOREIGN KEY (check_element_type_id, schema_release_id)
        REFERENCES release_check_element_type (id, schema_release_id) ON DELETE RESTRICT
);

CREATE TABLE release_unit_under_test (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    schema_release_id bigint NOT NULL,
    origin_id bigint NOT NULL,
    category_id bigint NOT NULL,
    name varchar(100) NOT NULL,
    CONSTRAINT uq_release_unit_under_test_origin UNIQUE (schema_release_id, origin_id),
    CONSTRAINT uq_release_unit_under_test_id_schema_release UNIQUE (id, schema_release_id),
    CONSTRAINT fk_release_unit_under_test_schema_release FOREIGN KEY (schema_release_id)
        REFERENCES schema_release (id) ON DELETE RESTRICT,
    CONSTRAINT fk_release_unit_under_test_category FOREIGN KEY (category_id, schema_release_id)
        REFERENCES release_category (id, schema_release_id) ON DELETE RESTRICT
);

CREATE TABLE release_check_element (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    schema_release_id bigint NOT NULL,
    origin_id bigint NOT NULL,
    unit_under_test_id bigint NOT NULL,
    categorized_check_element_type_id bigint NOT NULL,
    max_value numeric,
    CONSTRAINT uq_release_check_element_origin UNIQUE (schema_release_id, origin_id),
    CONSTRAINT fk_release_check_element_schema_release FOREIGN KEY (schema_release_id)
        REFERENCES schema_release (id) ON DELETE RESTRICT,
    CONSTRAINT fk_release_check_element_unit_under_test FOREIGN KEY (unit_under_test_id, schema_release_id)
        REFERENCES release_unit_under_test (id, schema_release_id) ON DELETE RESTRICT,
    CONSTRAINT fk_release_check_element_cct FOREIGN KEY (categorized_check_element_type_id, schema_release_id)
        REFERENCES release_categorized_check_element_type (id, schema_release_id) ON DELETE RESTRICT
);

CREATE INDEX ix_schema_release_check_schema_id ON schema_release (check_schema_id);
CREATE INDEX ix_release_category_schema_release_id ON release_category (schema_release_id);
CREATE INDEX ix_release_check_element_type_schema_release_id ON release_check_element_type (schema_release_id);
CREATE INDEX ix_release_cct_schema_release_id ON release_categorized_check_element_type (schema_release_id);
CREATE INDEX ix_release_cct_category_id ON release_categorized_check_element_type (category_id);
CREATE INDEX ix_release_cct_check_element_type_id ON release_categorized_check_element_type (check_element_type_id);
CREATE INDEX ix_release_unit_under_test_schema_release_id ON release_unit_under_test (schema_release_id);
CREATE INDEX ix_release_unit_under_test_category_id ON release_unit_under_test (category_id);
CREATE INDEX ix_release_check_element_schema_release_id ON release_check_element (schema_release_id);
CREATE INDEX ix_release_check_element_unit_under_test_id ON release_check_element (unit_under_test_id);
CREATE INDEX ix_release_check_element_cct_id ON release_check_element (categorized_check_element_type_id);
