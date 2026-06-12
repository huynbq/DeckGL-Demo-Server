import { z } from 'zod';

export type Bounds = {
  west: number;
  south: number;
  east: number;
  north: number;
};

const numericString = z.coerce.number().finite();

export const boundsQuerySchema = z
  .object({
    west: numericString.min(-180).max(180),
    south: numericString.min(-90).max(90),
    east: numericString.min(-180).max(180),
    north: numericString.min(-90).max(90),
    limit: z.coerce.number().int().positive().optional()
  })
  .refine((query) => query.west < query.east, {
    message: 'west must be smaller than east',
    path: ['west']
  })
  .refine((query) => query.south < query.north, {
    message: 'south must be smaller than north',
    path: ['south']
  });
