# Vietnam Population Backend

Fastify + TypeScript backend for mutable Vietnam population points.

The database is the source of truth. The API queries Postgres/PostGIS by viewport bounds and returns compact binary data for Deck.gl typed-array rendering.

## Setup

```bash
npm install
copy .env.example .env
```

Create a Postgres database with PostGIS, then run:

```bash
psql "$DATABASE_URL" -f sql/schema.sql
npm run db:import -- ../Vietnam-dataset/vietnam_population.json
npm run dev
```

## API

```txt
GET /health
GET /api/metadata
GET /api/points?west=106&south=10&east=107&north=11&limit=200000
PATCH /api/people/:id
```

`GET /api/points` returns `application/octet-stream`.

Binary record format:

```txt
id        BigUint64 little-endian 8 bytes
longitude Float32   little-endian 4 bytes
latitude  Float32   little-endian 4 bytes
age       Uint8                   1 byte
gender    Uint8                   1 byte
```

Record size: `18` bytes.

Gender:

```txt
0 = male
1 = female
```

## Update Example

```bash
curl -X PATCH http://localhost:4000/api/people/1 ^
  -H "Content-Type: application/json" ^
  -d "{\"age\":33,\"longitude\":106.7,\"latitude\":10.8}"
```
