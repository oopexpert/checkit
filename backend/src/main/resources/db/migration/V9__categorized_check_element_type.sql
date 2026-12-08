CREATE TABLE categorized_check_element_type (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  check_schema_id bigint NOT NULL, category_id bigint NOT NULL, check_element_type_id bigint NOT NULL,
  importance smallint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by varchar(30) NOT NULL, updated_by varchar(30) NOT NULL, version bigint NOT NULL DEFAULT 0,
  CONSTRAINT uq_cct_category_type UNIQUE (category_id, check_element_type_id),
  CONSTRAINT uq_cct_id_category UNIQUE (id, category_id),
  CONSTRAINT ck_cct_importance CHECK (importance BETWEEN 1 AND 10),
  CONSTRAINT fk_cct_category_schema FOREIGN KEY (category_id, check_schema_id) REFERENCES category (id, check_schema_id) ON DELETE RESTRICT,
  CONSTRAINT fk_cct_type_schema FOREIGN KEY (check_element_type_id, check_schema_id) REFERENCES check_element_type (id, check_schema_id) ON DELETE RESTRICT);
CREATE INDEX ix_cct_schema ON categorized_check_element_type (check_schema_id);
CREATE INDEX ix_cct_type ON categorized_check_element_type (check_element_type_id);
