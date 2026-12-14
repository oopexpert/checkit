DELETE FROM check_rating r
USING check_item i
WHERE r.check_id = i.check_id
  AND r.unit_id = i.unit_id
  AND r.categorized_check_element_type_id = i.categorized_check_element_type_id
  AND i.quantity = 0;

UPDATE check_item
SET reason = COALESCE(reason, 'Menge 0'), quantity = NULL
WHERE quantity = 0;

ALTER TABLE check_item
    DROP CONSTRAINT ck_check_item_quantity,
    ADD CONSTRAINT ck_check_item_quantity
        CHECK (quantity IS NULL OR (quantity > 0 AND quantity <= 1000000 AND scale(quantity) <= 6));
