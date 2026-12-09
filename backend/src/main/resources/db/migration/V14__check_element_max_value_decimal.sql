ALTER TABLE check_element
    ALTER COLUMN max_value TYPE numeric;

ALTER TABLE check_element
    DROP CONSTRAINT ck_check_element_max_value;

ALTER TABLE check_element
    ADD CONSTRAINT ck_check_element_max_value
        CHECK (max_value IS NULL OR (max_value > 0 AND max_value <= 1000000));
