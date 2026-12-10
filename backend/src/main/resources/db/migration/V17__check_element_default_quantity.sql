ALTER TABLE check_element RENAME COLUMN max_value TO default_quantity;
ALTER TABLE check_element RENAME CONSTRAINT ck_check_element_max_value TO ck_check_element_default_quantity;

ALTER TABLE release_check_element RENAME COLUMN max_value TO default_quantity;
