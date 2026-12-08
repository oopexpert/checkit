CREATE TABLE check_element (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  unit_under_test_id bigint NOT NULL, categorized_check_element_type_id bigint NOT NULL, category_id bigint NOT NULL,
  max_value integer NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by varchar(30) NOT NULL, updated_by varchar(30) NOT NULL, version bigint NOT NULL DEFAULT 0,
  CONSTRAINT uq_check_element_unit_type UNIQUE (unit_under_test_id, categorized_check_element_type_id),
  CONSTRAINT ck_check_element_max_value CHECK (max_value IS NULL OR max_value BETWEEN 1 AND 1000000),
  CONSTRAINT fk_check_element_unit_category FOREIGN KEY (unit_under_test_id, category_id) REFERENCES unit_under_test (id, category_id) ON DELETE RESTRICT,
  CONSTRAINT fk_check_element_cct_category FOREIGN KEY (categorized_check_element_type_id, category_id) REFERENCES categorized_check_element_type (id, category_id) ON DELETE RESTRICT);
CREATE INDEX ix_check_element_cct ON check_element (categorized_check_element_type_id);
CREATE INDEX ix_check_element_category ON check_element (category_id);
