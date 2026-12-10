CREATE TABLE check_item (
    check_id bigint NOT NULL,
    profile_release_id bigint NOT NULL,
    schema_release_id bigint NOT NULL,
    unit_id bigint NOT NULL,
    categorized_check_element_type_id bigint NOT NULL,
    quantity numeric,
    reason varchar(500),
    CONSTRAINT pk_check_item PRIMARY KEY (check_id, unit_id, categorized_check_element_type_id),
    CONSTRAINT fk_check_item_check FOREIGN KEY (check_id, profile_release_id, schema_release_id)
        REFERENCES check_record (id, profile_release_id, schema_release_id) ON DELETE RESTRICT,
    CONSTRAINT fk_check_item_unit FOREIGN KEY (unit_id, schema_release_id)
        REFERENCES release_unit_under_test (id, schema_release_id) ON DELETE RESTRICT,
    CONSTRAINT fk_check_item_assignment FOREIGN KEY (categorized_check_element_type_id, schema_release_id)
        REFERENCES release_categorized_check_element_type (id, schema_release_id) ON DELETE RESTRICT,
    CONSTRAINT ck_check_item_quantity CHECK (quantity IS NULL OR (quantity >= 0 AND quantity <= 1000000 AND scale(quantity) <= 6)),
    CONSTRAINT ck_check_item_reason CHECK (reason IS NULL OR length(btrim(reason)) BETWEEN 1 AND 500)
);

CREATE TABLE check_rating (
    check_id bigint NOT NULL,
    profile_release_id bigint NOT NULL,
    schema_release_id bigint NOT NULL,
    unit_id bigint NOT NULL,
    categorized_check_element_type_id bigint NOT NULL,
    quality_element_type_id bigint NOT NULL,
    value numeric NOT NULL,
    CONSTRAINT pk_check_rating PRIMARY KEY (check_id, unit_id, categorized_check_element_type_id, quality_element_type_id),
    CONSTRAINT fk_check_rating_check FOREIGN KEY (check_id, profile_release_id, schema_release_id)
        REFERENCES check_record (id, profile_release_id, schema_release_id) ON DELETE RESTRICT,
    CONSTRAINT fk_check_rating_item FOREIGN KEY (check_id, unit_id, categorized_check_element_type_id)
        REFERENCES check_item (check_id, unit_id, categorized_check_element_type_id) ON DELETE RESTRICT,
    CONSTRAINT fk_check_rating_quality FOREIGN KEY (quality_element_type_id, profile_release_id)
        REFERENCES release_quality_element_type (id, profile_release_id) ON DELETE RESTRICT,
    CONSTRAINT ck_check_rating_value CHECK (value >= 0 AND scale(value) <= 6)
);

CREATE INDEX ix_check_item_check_id ON check_item (check_id);
CREATE INDEX ix_check_item_profile_release_id ON check_item (profile_release_id);
CREATE INDEX ix_check_item_schema_release_id ON check_item (schema_release_id);
CREATE INDEX ix_check_item_unit_id ON check_item (unit_id);
CREATE INDEX ix_check_item_assignment_id ON check_item (categorized_check_element_type_id);
CREATE INDEX ix_check_rating_check_id ON check_rating (check_id);
CREATE INDEX ix_check_rating_profile_release_id ON check_rating (profile_release_id);
CREATE INDEX ix_check_rating_schema_release_id ON check_rating (schema_release_id);
CREATE INDEX ix_check_rating_unit_id ON check_rating (unit_id);
CREATE INDEX ix_check_rating_assignment_id ON check_rating (categorized_check_element_type_id);
CREATE INDEX ix_check_rating_quality_id ON check_rating (quality_element_type_id);
