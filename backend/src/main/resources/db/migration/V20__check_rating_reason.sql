ALTER TABLE check_rating ALTER COLUMN value DROP NOT NULL;
ALTER TABLE check_rating ADD COLUMN reason varchar(500);

ALTER TABLE check_rating
    ADD CONSTRAINT ck_check_rating_state CHECK ((value IS NULL) <> (reason IS NULL)),
    ADD CONSTRAINT ck_check_rating_reason CHECK (reason IS NULL OR length(btrim(reason)) BETWEEN 1 AND 500);
