import { z } from 'zod';

export const albumPurposeSchema = z.enum([
  'EXHIBITION',
  'WEDDING',
  'FRIENDS',
  'INDIVIDUAL',
  'GROUP',
  'CUSTOM',
]);

export const visibilitySchema = z.enum(['PUBLIC', 'PRIVATE']);

export const MAX_CUSTOM_PURPOSE_LENGTH = 40;

export const customPurposeSchema = z
  .string()
  .trim()
  .min(2, 'Custom purpose must be at least 2 characters')
  .max(MAX_CUSTOM_PURPOSE_LENGTH, `Custom purpose can have at most ${MAX_CUSTOM_PURPOSE_LENGTH} characters`);

export const createAlbumSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
    description: z.string().trim().max(2000).optional(),
    purpose: albumPurposeSchema,
    customPurpose: customPurposeSchema.optional(),
    visibility: visibilitySchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.purpose === 'CUSTOM' && !value.customPurpose) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customPurpose'],
        message: 'Custom purpose is required when purpose is CUSTOM',
      });
    }
    if (value.purpose !== 'CUSTOM' && value.customPurpose !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customPurpose'],
        message: 'Custom purpose is only allowed when purpose is CUSTOM',
      });
    }
  });

export const updateAlbumSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    purpose: albumPurposeSchema.optional(),
    customPurpose: customPurposeSchema.nullable().optional(),
    visibility: visibilitySchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Nothing to update' })
  .superRefine((value, ctx) => {
    if (value.purpose === 'CUSTOM' && value.customPurpose === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customPurpose'],
        message: 'Custom purpose is required when purpose is CUSTOM',
      });
    }
    if (value.purpose !== undefined && value.purpose !== 'CUSTOM' && value.customPurpose != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customPurpose'],
        message: 'Custom purpose is only allowed when purpose is CUSTOM',
      });
    }
  });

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
