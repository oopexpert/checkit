CREATE TABLE check_element_type (
    id bigint generated always as identity PRIMARY KEY,
    check_schema_id bigint NOT NULL REFERENCES check_schema(id) ON DELETE RESTRICT,
    name varchar(100) NOT NULL,
    name_key varchar(200) NOT NULL,
    unit varchar(20),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    created_by varchar(30) NOT NULL,
    updated_by varchar(30) NOT NULL,
    version bigint NOT NULL DEFAULT 0,
    CONSTRAINT check_element_type_unit_length CHECK (unit IS NULL OR char_length(unit) BETWEEN 1 AND 20),
    CONSTRAINT check_element_type_schema_name_key UNIQUE (check_schema_id, name_key),
    CONSTRAINT check_element_type_id_schema UNIQUE (id, check_schema_id)
);

CREATE INDEX check_element_type_schema_id_idx ON check_element_type(check_schema_id);
