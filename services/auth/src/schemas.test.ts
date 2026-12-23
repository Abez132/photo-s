import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema, updateRoleSchema } from './schemas.js';

describe('registerSchema', () => {
  const valid = { email: 'meron@gallery.local', name: 'Meron Tesfaye', password: 'Password123!' };

  it('accepts a valid registration without a role (defaults to OWNER)', () => {
    const value = registerSchema.parse(valid);
    expect(value).toEqual(valid);
    expect(value.role).toBeUndefined();
  });

  it('accepts the VIEWER role but never ADMIN across the public route', () => {
    expect(registerSchema.parse({ ...valid, role: 'VIEWER' }).role).toBe('VIEWER');
    const admin = registerSchema.safeParse({ ...valid, role: 'ADMIN' });
    expect(admin.success).toBe(false);
  });

  it('rejects malformed e-mail, short names and weak passwords', () => {
    expect(registerSchema.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, name: 'M' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: 'short1' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: 'onlyletters' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: '12345678' }).success).toBe(false);
  });

  it('normalises nothing itself: the service lowercases the e-mail', () => {
    const value = registerSchema.parse({ ...valid, email: 'Meron@Gallery.Local' });
    expect(value.email).toBe('Meron@Gallery.Local');
  });
});

describe('loginSchema', () => {
  it('accepts any non-empty password so old accounts still sign in', () => {
    expect(loginSchema.parse({ email: 'a@b.co', password: 'x' })).toEqual({ email: 'a@b.co', password: 'x' });
  });

  it('rejects an empty password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('updateRoleSchema', () => {
  it('accepts exactly the three roles', () => {
    for (const role of ['ADMIN', 'OWNER', 'VIEWER']) {
      expect(updateRoleSchema.parse({ role }).role).toBe(role);
    }
  });

  it('rejects an unknown role', () => {
    expect(updateRoleSchema.safeParse({ role: 'SUPERUSER' }).success).toBe(false);
  });
});
