import 'dotenv/config';

const numberFromEnv = (name: string, fallback: number) => {
  const value = process.env[name];
  if (!value) return fallback;

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${name} must be a finite number`);
  }

  return parsed;
};

export const config = {
  port: numberFromEnv('PORT', 4000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/vietnam_population',
  defaultPointLimit: numberFromEnv('DEFAULT_POINT_LIMIT', 200_000),
  maxPointLimit: numberFromEnv('MAX_POINT_LIMIT', 1_000_000),
  defaultChunkPointLimit: numberFromEnv('DEFAULT_CHUNK_POINT_LIMIT', 100_000),
  maxChunkPointLimit: numberFromEnv('MAX_CHUNK_POINT_LIMIT', 200_000)
};
