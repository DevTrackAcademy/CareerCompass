/** The career roles that students suggest: the list, the suggestions while typing, and what is added. */
import { describe, expect, it } from 'vitest';
import { addRole, CAREER_ROLES, cleanRole, isSameRole, MAX_ROLE_LENGTH, MAX_ROLES, suggestRoles } from '../../src/lib/career-roles.js';
import { createCareerConfig } from '../../src/v2/content/careerConfig.ts';

const DIRECTIONS = createCareerConfig().careers.map(({ id, name }) => ({ id, name }));
const NOTHING = { roles: [], directionIds: [] };
const names = (text, choice = NOTHING) => suggestRoles(text, choice, DIRECTIONS).map(({ name }) => name);
const add = (text, choice = NOTHING) => addRole(choice, text, DIRECTIONS);

describe('the list', () => {
  it('keeps to the limit of 25 characters, and repeats neither itself nor one of the 16 directions', () => {
    expect(MAX_ROLE_LENGTH).toBe(25);
    expect(CAREER_ROLES.filter((name) => cleanRole(name) !== name)).toEqual([]);
    const all = [...CAREER_ROLES, ...DIRECTIONS.map(({ name }) => name)];
    expect(all.filter((name, i) => all.findIndex((other) => isSameRole(other, name)) !== i)).toEqual([]);
  });
});

describe('suggestions while typing', () => {
  it('begin with the names that begin with the text, in any spelling, and are never more than five', () => {
    expect(names('DATA')).toEqual(['Data Analyst', 'Data Architect', 'Data Engineer', 'Data Scientist', 'Database Administrator']);
    expect(names('analyst')[0]).toMatch(/ Analyst$/);
    expect(names('ui ux')).toEqual(['UI/UX Design']);
    expect(names('ops')).toContain('MLOps Engineer');
    expect(names('e')).toHaveLength(5);
    for (const text of ['', '  ', '(', 'zzz']) expect(names(text)).toEqual([]);
  });

  it('say which ones are directions, and leave out what is already chosen', () => {
    expect(suggestRoles('data e', NOTHING, DIRECTIONS)).toEqual([{ name: 'Data Engineer', isDirection: true }]);
    expect(names('data', { roles: ['data analyst'], directionIds: ['data-engineer'] })).toEqual(['Data Architect', 'Data Scientist', 'Database Administrator']);
  });
});

describe('adding', () => {
  it('takes a role from the list in its own spelling, and any other as it was typed', () => {
    expect(add('  data   scientist ').roles).toEqual(['Data Scientist']);
    expect(add('Wildlife  Film Maker', { roles: ['Pilot'], directionIds: [] }).roles).toEqual(['Pilot', 'Wildlife Film Maker']);
  });

  it('ticks a direction instead of adding its name, also when the field cut the name off', () => {
    for (const text of ['Data Engineer', 'data engineer']) expect(add(text)).toMatchObject({ roles: [], directionIds: ['data-engineer'] });
    const long = 'DevOps / Platform Engineering';
    for (const text of [long, long.slice(0, MAX_ROLE_LENGTH)]) expect(add(text)).toMatchObject({ roles: [], directionIds: ['devops-platform'] });
    expect(add('Data Engineer', { roles: [], directionIds: ['data-engineer'] }).directionIds).toEqual(['data-engineer']);
  });

  it('says why it refuses one', () => {
    const { problem } = add('x'.repeat(26));
    expect(problem).toContain('25 characters');
    for (const text of ['', '  ', '42', 'Pi\u0007lot']) expect(add(text)).toEqual({ problem });
    expect(add('PILOT', { roles: ['Pilot'], directionIds: [] }).problem).toBe('Pilot is already in your list.');
    const full = { roles: Array.from({ length: MAX_ROLES }, (_, i) => `Role ${'abcdefghij'[i]}`), directionIds: [] };
    expect(add('Pilot', full).problem).toContain('up to 10');
    expect(add('Data Engineer', full).directionIds).toEqual(['data-engineer']);
  });
});
