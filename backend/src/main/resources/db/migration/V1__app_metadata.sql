CREATE TABLE app_metadata (
    key        VARCHAR(64)  PRIMARY KEY,
    value      VARCHAR(256) NOT NULL,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
INSERT INTO app_metadata (key, value) VALUES ('schema.origin', 'checkit');
