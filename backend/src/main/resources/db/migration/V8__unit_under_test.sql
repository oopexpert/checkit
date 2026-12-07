CREATE TABLE unit_under_test (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    check_schema_id bigint NOT NULL REFERENCES check_schema(id) ON DELETE RESTRICT,
    category_id bigint NOT NULL,
    name varchar(100) NOT NULL,
    name_key varchar(200) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    created_by varchar(30) NOT NULL,
    updated_by varchar(30) NOT NULL,
    version bigint NOT NULL DEFAULT 0,
    CONSTRAINT uq_unit_under_test_schema_name UNIQUE (check_schema_id, name_key),
    CONSTRAINT uq_unit_under_test_id_category UNIQUE (id, category_id),
    CONSTRAINT fk_unit_under_test_category_schema FOREIGN KEY (category_id, check_schema_id)
        REFERENCES category (id, check_schema_id) ON DELETE RESTRICT
);

CREATE INDEX ix_unit_under_test_check_schema_id ON unit_under_test (check_schema_id);
CREATE INDEX ix_unit_under_test_category_id ON unit_under_test (category_id);
