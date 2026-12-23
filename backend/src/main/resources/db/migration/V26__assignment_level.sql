ALTER TABLE categorized_check_element_type
    ADD COLUMN level smallint NOT NULL DEFAULT 5,
    ADD CONSTRAINT ck_cct_level CHECK (level BETWEEN 1 AND 10);

ALTER TABLE release_categorized_check_element_type
    ADD COLUMN level smallint NOT NULL DEFAULT 5,
    ADD CONSTRAINT ck_release_cct_level CHECK (level BETWEEN 1 AND 10);
