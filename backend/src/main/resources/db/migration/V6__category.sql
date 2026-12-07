CREATE TABLE category (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    check_schema_id bigint NOT NULL REFERENCES check_schema(id) ON DELETE RESTRICT,
    name varchar(100) NOT NULL,
    name_key varchar(200) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    created_by varchar(30) NOT NULL,
    updated_by varchar(30) NOT NULL,
    version bigint NOT NULL DEFAULT 0,
    CONSTRAINT uq_category_schema_name UNIQUE (check_schema_id, name_key),
    CONSTRAINT uq_category_id_schema UNIQUE (id, check_schema_id)
);

CREATE INDEX ix_category_check_schema_id ON category (check_schema_id);
