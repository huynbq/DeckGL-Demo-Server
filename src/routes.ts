import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { boundsQuerySchema } from './bounds.js';
import { encodePeople, PERSON_BINARY_FORMAT, PERSON_RECORD_SIZE, type PersonRow } from './binary.js';
import { config } from './config.js';
import { pool } from './db.js';

const updatePersonSchema = z
  .object({
    longitude: z.number().finite().min(-180).max(180).optional(),
    latitude: z.number().finite().min(-90).max(90).optional(),
    age: z.number().int().min(0).max(120).optional(),
    gender: z.union([z.literal(0), z.literal(1)]).optional()
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field is required'
  });

const chunkQuerySchema = z.object({
  afterId: z.coerce.bigint().nonnegative().optional(),
  limit: z.coerce.number().int().positive().optional()
});

export const registerRoutes = async (app: FastifyInstance) => {
  app.get('/health', async () => ({ ok: true }));

  app.get('/api/metadata', async () => {
    const result = await pool.query<{
      total: string;
      male: string;
      female: string;
      min_age: number | null;
      max_age: number | null;
      average_age: string | null;
      west: number | null;
      south: number | null;
      east: number | null;
      north: number | null;
    }>(`
      SELECT
        COUNT(*)::text AS total,
        COUNT(*) FILTER (WHERE gender = 0)::text AS male,
        COUNT(*) FILTER (WHERE gender = 1)::text AS female,
        MIN(age) AS min_age,
        MAX(age) AS max_age,
        AVG(age)::text AS average_age,
        MIN(longitude) AS west,
        MIN(latitude) AS south,
        MAX(longitude) AS east,
        MAX(latitude) AS north
      FROM people
    `);

    const stats = result.rows[0];

    return {
      format: PERSON_BINARY_FORMAT,
      recordSize: PERSON_RECORD_SIZE,
      coordinateSystem: 'EPSG:4326',
      bounds: {
        west: stats.west,
        south: stats.south,
        east: stats.east,
        north: stats.north
      },
      stats: {
        total: Number(stats.total),
        male: Number(stats.male),
        female: Number(stats.female),
        minAge: stats.min_age,
        maxAge: stats.max_age,
        averageAge: stats.average_age === null ? null : Number(stats.average_age)
      }
    };
  });

  app.get('/api/points', async (request, reply) => {
    const parsed = boundsQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid bounds query', details: parsed.error.flatten() });
    }

    const limit = Math.min(parsed.data.limit ?? config.defaultPointLimit, config.maxPointLimit);
    const { west, south, east, north } = parsed.data;

    const result = await pool.query<PersonRow>(
      `
        SELECT id, longitude, latitude, age, gender
        FROM people
        WHERE geom && ST_MakeEnvelope($1, $2, $3, $4, 4326)
        ORDER BY id
        LIMIT $5
      `,
      [west, south, east, north, limit]
    );

    const buffer = encodePeople(result.rows);

    return reply
      .header('content-type', 'application/octet-stream')
      .header('x-binary-format', PERSON_BINARY_FORMAT)
      .header('x-record-size', PERSON_RECORD_SIZE.toString())
      .header('x-point-count', result.rows.length.toString())
      .send(buffer);
  });

  app.get('/api/points/chunk', async (request, reply) => {
    const parsed = chunkQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid chunk query', details: parsed.error.flatten() });
    }

    const afterId = parsed.data.afterId ?? 0n;
    const limit = Math.min(parsed.data.limit ?? config.defaultChunkPointLimit, config.maxChunkPointLimit);

    const result = await pool.query<PersonRow>(
      `
        SELECT id, longitude, latitude, age, gender
        FROM people
        WHERE id > $1
        ORDER BY id
        LIMIT $2
      `,
      [afterId.toString(), limit]
    );

    const buffer = encodePeople(result.rows);
    const nextAfterId = result.rows.length > 0 ? result.rows[result.rows.length - 1].id.toString() : afterId.toString();
    const hasMore = result.rows.length === limit;

    return reply
      .header('content-type', 'application/octet-stream')
      .header('x-binary-format', PERSON_BINARY_FORMAT)
      .header('x-record-size', PERSON_RECORD_SIZE.toString())
      .header('x-point-count', result.rows.length.toString())
      .header('x-next-after-id', nextAfterId)
      .header('x-has-more', hasMore.toString())
      .send(buffer);
  });

  app.patch('/api/people/:id', async (request, reply) => {
    const params = z.object({ id: z.coerce.bigint().positive() }).safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'Invalid person id', details: params.error.flatten() });
    }

    const body = updatePersonSchema.safeParse(request.body);
    if (!body.success) {
      return reply.code(400).send({ error: 'Invalid update body', details: body.error.flatten() });
    }

    const fields: string[] = [];
    const values: unknown[] = [];

    for (const [key, value] of Object.entries(body.data)) {
      values.push(value);
      fields.push(`${key} = $${values.length}`);
    }

    values.push(params.data.id.toString());

    const result = await pool.query(
      `
        UPDATE people
        SET ${fields.join(', ')}, updated_at = now()
        WHERE id = $${values.length}
        RETURNING id, longitude, latitude, age, gender, updated_at
      `,
      values
    );

    if (result.rowCount === 0) {
      return reply.code(404).send({ error: 'Person not found' });
    }

    return result.rows[0];
  });
};
