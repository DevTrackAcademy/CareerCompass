import { describe, expect, it, vi } from 'vitest';

// The module reads .neon when it loads, and a fresh clone has none.
vi.mock('node:fs', () => ({ readFileSync: () => '{"projectId":"test-project"}' }));
const { assertDisposable } = await import('../e2e/disposable-branch.mjs');

const soon = new Date(Date.now() + 60_000).toISOString();
const own = { id: 'br-new', name: 'e2e-1', default: false, protected: false, expires_at: soon };
const existing = ['br-production', 'br-dev'];

describe('which Neon branch the end-to-end tests may use', () => {
  it('accepts the temporary branch created by the run', () => {
    expect(() => assertDisposable(own, 'br-new', existing)).not.toThrow();
  });

  it.each([
    ['production', { ...own, id: 'br-production', name: 'production', default: true }, 'br-production'],
    ['dev', { ...own, id: 'br-dev', name: 'dev', expires_at: undefined }, 'br-dev'],
    ['an existing branch with a test name', { ...own, id: 'br-dev' }, 'br-dev'],
    ['a branch the run did not create', { ...own, id: 'br-other' }, 'br-new'],
    ['a branch with another name', { ...own, name: 'dev' }, 'br-new'],
    ['the default branch', { ...own, default: true }, 'br-new'],
    ['a protected branch', { ...own, protected: true }, 'br-new'],
    ['a branch that never expires', { ...own, expires_at: undefined }, 'br-new'],
    ['a missing branch', undefined, 'br-new'],
  ])('refuses %s', (_, branch, createdId) => {
    expect(() => assertDisposable(branch, createdId, existing)).toThrow();
  });
});
