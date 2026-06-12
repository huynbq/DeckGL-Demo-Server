export const PERSON_BINARY_FORMAT = 'binary-person-v1';
export const PERSON_RECORD_SIZE = 18;

export type PersonRow = {
  id: string | number | bigint;
  longitude: string | number;
  latitude: string | number;
  age: string | number;
  gender: string | number;
};

export const encodePeople = (rows: PersonRow[]) => {
  const buffer = Buffer.allocUnsafe(rows.length * PERSON_RECORD_SIZE);

  rows.forEach((row, index) => {
    const offset = index * PERSON_RECORD_SIZE;

    buffer.writeBigUInt64LE(BigInt(row.id), offset);
    buffer.writeFloatLE(Number(row.longitude), offset + 8);
    buffer.writeFloatLE(Number(row.latitude), offset + 12);
    buffer.writeUInt8(Number(row.age), offset + 16);
    buffer.writeUInt8(Number(row.gender), offset + 17);
  });

  return buffer;
};
