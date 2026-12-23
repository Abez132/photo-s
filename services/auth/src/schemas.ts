import { z } from 'zod';
import { PASSWORD_MIN_LENGTH } from '@gallery/common';

export const registerSchema = z.object({
  email: z.string().email().max(190),
  name: z.string().min(2).max(80),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH)
    .max(128)
    .regex(/[a-zA-Z]/, 'Password must contain a letter')
    .regex(/[0-9]/, 'Password must contain a digit'),
  role: z.enum(['OWNER', 'VIEWER']).optional(),
});

export const loginSchema = z.object({
  email: z.string().email().max(190),
  password: z.string().min(1).max(128),
});

export const updateRoleSchema = z.object({
  role: z.enum(['ADMIN', 'OWNER', 'VIEWER']),
});

export const updateTierSchema = z.object({
  tier: z.enum(['FREE', 'PREMIUM']),
});

export type RegisterBody = z.infer<typeof registerSchema>;
export type LoginBody = z.infer<typeof loginSchema>;
