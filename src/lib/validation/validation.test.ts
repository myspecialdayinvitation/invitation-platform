import { describe, expect, it } from 'vitest';
import { categoryFormSchema } from './category';
import { loginSchema, newPasswordSchema } from './auth';

describe('loginSchema', () => {
  it('normalises the email and requires a password', () => {
    expect(loginSchema.parse({ email: '  Admin@Example.COM ', password: 'x' }).email).toBe(
      'admin@example.com',
    );
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('newPasswordSchema', () => {
  it('enforces strength and confirmation', () => {
    expect(newPasswordSchema.safeParse({ password: 'short1', confirm: 'short1' }).success).toBe(false);
    expect(
      newPasswordSchema.safeParse({ password: 'onlyletterslong', confirm: 'onlyletterslong' }).success,
    ).toBe(false);
    const mismatch = newPasswordSchema.safeParse({ password: 'GoodPassword1', confirm: 'GoodPassword2' });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error?.issues[0]?.path).toEqual(['confirm']);
    expect(newPasswordSchema.safeParse({ password: 'GoodPassword1', confirm: 'GoodPassword1' }).success).toBe(
      true,
    );
  });
});

describe('categoryFormSchema', () => {
  const valid = {
    name: 'Garden Party',
    slug: 'garden-party',
    group_key: 'other',
    description: '',
    recommended_sections: ['cover', 'rsvp'],
  };

  it('accepts valid input and converts empty description to null', () => {
    const out = categoryFormSchema.parse(valid);
    expect(out.description).toBeNull();
  });

  it('rejects bad slugs, groups and sections', () => {
    expect(categoryFormSchema.safeParse({ ...valid, slug: 'Garden Party' }).success).toBe(false);
    expect(categoryFormSchema.safeParse({ ...valid, slug: 'garden--party' }).success).toBe(false);
    expect(categoryFormSchema.safeParse({ ...valid, group_key: 'nope' }).success).toBe(false);
    expect(categoryFormSchema.safeParse({ ...valid, recommended_sections: ['not_a_section'] }).success).toBe(
      false,
    );
    expect(categoryFormSchema.safeParse({ ...valid, recommended_sections: ['cover', 'cover'] }).success).toBe(
      false,
    );
    expect(categoryFormSchema.safeParse({ ...valid, name: 'x' }).success).toBe(false);
  });
});
