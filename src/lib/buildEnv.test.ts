import { describe, expect, it } from 'vitest';
import { buildEnvProblem } from './buildEnv';

const cloud = { VITE_SUPABASE_URL: 'https://project.example.test', VITE_SUPABASE_ANON_KEY: 'anon-key' };
const domain = '@example.test';

describe('buildEnvProblem', () => {
  it('lets a device-only build through with or without a contact address', () => {
    expect(buildEnvProblem({})).toBeNull();
    expect(buildEnvProblem({ VITE_CONTACT_EMAIL: 'someone@example.test' })).toBeNull();
    expect(buildEnvProblem({ VITE_CONTACT_EMAIL: 'not an address' })).toBeNull();
  });

  it('treats one Supabase variable, or empty ones, as device-only', () => {
    expect(buildEnvProblem({ VITE_SUPABASE_URL: cloud.VITE_SUPABASE_URL })).toBeNull();
    expect(buildEnvProblem({ VITE_SUPABASE_ANON_KEY: cloud.VITE_SUPABASE_ANON_KEY })).toBeNull();
    expect(buildEnvProblem({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' })).toBeNull();
  });

  it('refuses a Supabase build with no contact address and names the variable', () => {
    expect(buildEnvProblem(cloud)).toContain('VITE_CONTACT_EMAIL');
    expect(buildEnvProblem({ ...cloud, VITE_CONTACT_EMAIL: undefined })).toContain('VITE_CONTACT_EMAIL');
    expect(buildEnvProblem({ ...cloud, VITE_CONTACT_EMAIL: '' })).toContain('VITE_CONTACT_EMAIL');
  });

  it('accepts a good address', () => {
    expect(buildEnvProblem({ ...cloud, VITE_CONTACT_EMAIL: 'someone@example.test' })).toBeNull();
    expect(buildEnvProblem({ ...cloud, VITE_CONTACT_EMAIL: 'first.last+tag@mail.example.test' })).toBeNull();
  });

  const bad: Record<string, string> = {
    'no @': 'someone.example.test',
    'two @': 'someone@@example.test',
    'spaces': 'some one@example.test',
    'trailing space': 'someone@example.test ',
    'two addresses': 'one@example.test, two@example.test',
    'no local part': '@example.test',
    'no dot in the domain': 'someone@localhost',
    'dot at the start of the domain': 'someone@.test',
    'dot at the end of the domain': 'someone@example.',
    'empty': '',
    'over 254 characters': 'a'.repeat(255 - domain.length) + domain,
  };

  for (const [why, value] of Object.entries(bad)) {
    it(`refuses an address with ${why}, without repeating it`, () => {
      const problem = buildEnvProblem({ ...cloud, VITE_CONTACT_EMAIL: value });
      expect(problem).toContain('VITE_CONTACT_EMAIL');
      if (value) expect(problem).not.toContain(value);
    });
  }

  it('accepts an address of exactly 254 characters', () => {
    expect(buildEnvProblem({ ...cloud, VITE_CONTACT_EMAIL: 'a'.repeat(254 - domain.length) + domain })).toBeNull();
  });
});
