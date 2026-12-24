import { z } from 'zod';

export const reportFilterSchema = z.object({
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'from must be YYYY-MM-DD')
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'to must be YYYY-MM-DD')
    .optional(),
  purpose: z
    .enum(['ALL', 'EXHIBITION', 'WEDDING', 'FRIENDS', 'INDIVIDUAL', 'GROUP', 'CUSTOM'])
    .optional(),
  albumId: z.string().min(1).optional(),
});

export const exportQuerySchema = reportFilterSchema.extend({
  format: z.enum(['pdf', 'xlsx']).default('pdf'),
});

export const galleryEventSchema = z.object({
  albumId: z.string().min(1),
  photoId: z.string().min(1).optional(),
  type: z.enum(['VIEW', 'DOWNLOAD']),
});
