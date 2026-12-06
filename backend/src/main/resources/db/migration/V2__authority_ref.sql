CREATE TABLE authority_ref (
    symbolic_name varchar(32) PRIMARY KEY,
    authority_type varchar(8) NOT NULL,
    authority_id bigint NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT authority_ref_type_check CHECK (authority_type IN ('RIGHT', 'ROLE'))
);
