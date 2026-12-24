import { z } from 'zod';

export const albumPurposeSchema = z.enum([
  'EXHIBITION',
  'WEDDING',
  'FRIENDS',
  'INDIVIDUAL',
  'GROUP',
]);

export const visibilitySchema = z.enum(['PUBLIC', 'PRIVATE']);

export const MAX_ALBUM_TAGS = 10;
export const MAX_TAG_LENGTH = 24;

export const albumTagSchema = z
  .string()
  .trim()
  .min(1, 'A tag cannot be empty')
  .max(MAX_TAG_LENGTH, `A tag can have at most ${MAX_TAG_LENGTH} characters`);

/** Trims, drops empty entries, removes case-insensitive duplicates and preserves order. */
export const albumTagsSchema = z
  .array(albumTagSchema)
  .max(MAX_ALBUM_TAGS, `An album can have at most ${MAX_ALBUM_TAGS} tags`)
  .transform((tags) => {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const tag of tags) {
      const key = tag.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(tag);
    }
    return unique;
  });

export const createAlbumSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().max(2000).optional(),
  purpose: albumPurposeSchema,
  visibility: visibilitySchema.optional(),
  tags: albumTagsSchema.optional(),
});

export const updateAlbumSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    purpose: albumPurposeSchema.optional(),
    visibility: visibilitySchema.optional(),
    tags: albumTagsSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Nothing to update' });

export const setCoverSchema = z.object({
  photoId: z.string().min(1).nullable(),
});

export const createShareLinkSchema = z.object({
  /** ISO date; must be in the future when present. */
  expiresAt: z
    .string()
    .datetime({ offset: true })
    .nullable()
    .optional()
    .refine((value) => !value || new Date(value).getTime() > Date.now(), {
      message: 'expiresAt must be in the future',
    }),
  recipientEmail: z.string().email().nullable().optional(),
});

export const createCommentSchema = z.object({
  body: z.string().trim().min(1).max(1000),
  authorName: z.string().trim().min(2).max(60).optional(),
});

export const listAlbumsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  purpose: albumPurposeSchema.optional(),
  visibility: visibilitySchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
