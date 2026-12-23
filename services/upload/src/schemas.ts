import { z } from 'zod';

export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_FILES_PER_REQUEST = 10;

export const summaryQuerySchema = z.object({
  albumIds: z.string().min(1),
});

/** Worker -> upload component: the result of processing one photo. */
export const processedPhotoSchema = z.object({
  status: z.enum(['READY', 'FAILED']),
  thumbnailKey: z.string().min(1).nullable().optional(),
  mediumKey: z.string().min(1).nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  variantBytes: z.number().int().min(0).optional(),
  error: z.string().max(500).nullable().optional(),
});

export type ProcessedPhotoInput = z.infer<typeof processedPhotoSchema>;
