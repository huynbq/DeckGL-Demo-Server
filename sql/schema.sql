CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS people (
  id BIGINT PRIMARY KEY,
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
  age SMALLINT NOT NULL CHECK (age >= 0 AND age <= 120),
  gender SMALLINT NOT NULL CHECK (gender IN (0, 1)),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  geom geometry(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
  ) STORED
);

CREATE INDEX IF NOT EXISTS people_geom_idx ON people USING GIST (geom);
CREATE INDEX IF NOT EXISTS people_updated_at_idx ON people (updated_at);
