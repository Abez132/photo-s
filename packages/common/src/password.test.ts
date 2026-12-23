import { describe, expect, it } from 'vitest';
import { PASSWORD_MIN_LENGTH, assertPasswordPolicy, hashPassword, verifyPassword } from './password.js';

describe('hashPassword / verifyPassword', () => {
  // bcryptjs is pure JavaScript; on a loaded machine these can take several seconds.
  it(
    'verifies the original password and rejects another one',
    async () => {
      const hash = await hashPassword('Password123!');
      expect(hash).not.toContain('Password123!');
      await expect(verifyPassword('Password123!', hash)).resolves.toBe(true);
      await expect(verifyPassword('Password124!', hash)).resolves.toBe(false);
    },
    20_000,
  );

  it(
    'produces a different hash for the same password (salted)',
    async () => {
      const [first, second] = await Promise.all([hashPassword('same-password-1'), hashPassword('same-password-1')]);
      expect(first).not.toBe(second);
      await expect(verifyPassword('same-password-1', first)).resolves.toBe(true);
      await expect(verifyPassword('same-password-1', second)).resolves.toBe(true);
    },
    20_000,
  );
});

describe('assertPasswordPolicy', () => {
  it('exports the documented minimum length', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
  });

  it('accepts a password with a letter and a digit of the minimum length', () => {
    expect(assertPasswordPolicy('abcd1234')).toBeNull();
    expect(assertPasswordPolicy('A1'.padEnd(PASSWORD_MIN_LENGTH, 'x'))).toBeNull();
  });

  it('rejects a password that is too short', () => {
    expect(assertPasswordPolicy('a1')).toMatch(/at least 8/);
    expect(assertPasswordPolicy('abc123')).toMatch(/at least 8/);
  });

  it('rejects a password without a letter or without a digit', () => {
    expect(assertPasswordPolicy('12345678')).toMatch(/letter and one digit/);
    expect(assertPasswordPolicy('abcdefgh')).toMatch(/letter and one digit/);
    expect(assertPasswordPolicy('!@#$%^&*')).toMatch(/letter and one digit/);
  });
});
