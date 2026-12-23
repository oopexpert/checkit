ALTER TABLE check_rating RENAME COLUMN reason TO comment;
ALTER TABLE check_rating ADD COLUMN not_rated boolean NOT NULL DEFAULT false;
UPDATE check_rating SET not_rated = true WHERE value IS NULL;
ALTER TABLE check_rating ALTER COLUMN not_rated DROP DEFAULT;
ALTER TABLE check_rating DROP CONSTRAINT ck_check_rating_state;
ALTER TABLE check_rating ADD CONSTRAINT ck_check_rating_state CHECK (
       (NOT not_rated AND (value IS NOT NULL OR comment IS NOT NULL))
    OR (not_rated AND value IS NULL AND comment IS NOT NULL));
