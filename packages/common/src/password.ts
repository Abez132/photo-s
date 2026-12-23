import bcrypt from 'bcryptjs';

const ROUNDS = 10;

/**
 * Password hashing lives in one place so the auth component and the seed script
 * can never drift apart.
 */
export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** Password policy used by register and by the auth component's OpenAPI schema. */
export const PASSWORD_MIN_LENGTH = 8;

export function assertPasswordPolicy(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must contain at least one letter and one digit';
  }
  return null;
}
