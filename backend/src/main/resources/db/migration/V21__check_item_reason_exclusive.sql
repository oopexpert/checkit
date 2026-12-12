DELETE FROM check_rating r
USING check_item i
WHERE r.check_id = i.check_id
  AND r.unit_id = i.unit_id
  AND r.categorized_check_element_type_id = i.categorized_check_element_type_id
  AND i.reason IS NOT NULL;

UPDATE check_item
SET quantity = NULL
WHERE reason IS NOT NULL;

ALTER TABLE check_item
    ADD CONSTRAINT ck_check_item_reason_exclusive
    CHECK (reason IS NULL OR quantity IS NULL);
