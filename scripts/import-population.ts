import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { closePool, pool } from '../src/db.js';

type SourcePerson = {
  id: number;
  latitude: number;
  longitude: number;
  age: number;
  gender: 'male' | 'female' | 0 | 1;
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultInput = path.resolve(__dirname, '../../Vietnam-dataset/vietnam_population.json');
const inputPath = path.resolve(process.argv[2] ?? defaultInput);
const batchSize = Number(process.env.IMPORT_BATCH_SIZE ?? 5000);

const parseLine = (line: string): SourcePerson | null => {
  const trimmed = line.trim();
  if (!trimmed || trimmed === '[' || trimmed === ']') return null;

  const json = trimmed.endsWith(',') ? trimmed.slice(0, -1) : trimmed;
  return JSON.parse(json) as SourcePerson;
};

const genderToNumber = (gender: SourcePerson['gender']) => {
  if (gender === 0 || gender === 'male') return 0;
  if (gender === 1 || gender === 'female') return 1;
  throw new Error(`Invalid gender: ${gender}`);
};

const insertBatch = async (batch: SourcePerson[]) => {
  if (batch.length === 0) return;

  const ids: string[] = [];
  const longitudes: number[] = [];
  const latitudes: number[] = [];
  const ages: number[] = [];
  const genders: number[] = [];

  for (const person of batch) {
    ids.push(String(person.id));
    longitudes.push(person.longitude);
    latitudes.push(person.latitude);
    ages.push(person.age);
    genders.push(genderToNumber(person.gender));
  }

  await pool.query(
    `
      INSERT INTO people (id, longitude, latitude, age, gender)
      SELECT * FROM unnest($1::bigint[], $2::double precision[], $3::double precision[], $4::smallint[], $5::smallint[])
      ON CONFLICT (id) DO UPDATE
      SET longitude = EXCLUDED.longitude,
          latitude = EXCLUDED.latitude,
          age = EXCLUDED.age,
          gender = EXCLUDED.gender,
          updated_at = now()
    `,
    [ids, longitudes, latitudes, ages, genders]
  );
};

const main = async () => {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }

  const stream = fs.createReadStream(inputPath, { encoding: 'utf8' });
  const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });
  const batch: SourcePerson[] = [];
  let imported = 0;

  for await (const line of lines) {
    const person = parseLine(line);
    if (!person) continue;

    batch.push(person);

    if (batch.length >= batchSize) {
      await insertBatch(batch);
      imported += batch.length;
      batch.length = 0;
      console.log(`Imported ${imported.toLocaleString()} people`);
    }
  }

  await insertBatch(batch);
  imported += batch.length;

  console.log(`Done. Imported ${imported.toLocaleString()} people from ${inputPath}`);
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
