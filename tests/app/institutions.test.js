/** The list of Indian institutions, its search, and what a choice from it means for a student. */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as profileRoute from '../../src/app/api/profile/route.js';
import { allChoices, findChoices, INSTITUTIONS, keyOf } from '../../src/lib/institutions.js';
import { loadActor } from '../../src/server/access.js';
import { college, studentProfile, userProfile } from '../../src/server/db/schema/index.js';
import { TERMS_VERSION } from '../../src/server/people/consent.js';
import { listStudents } from '../../src/server/people/people.js';
import { browser } from './browser.js';
import { startNeonAuth } from './fake-neon-auth.js';
import { addCollege, addUser, createDatabase, newPhone } from './helpers.js';

const search = (text, colleges = []) => findChoices(allChoices(colleges), text).map(({ name }) => name);

describe('the list', () => {
  it('has 100 to 150 institutions with a place, none of them twice', () => {
    expect(INSTITUTIONS.length).toBeGreaterThanOrEqual(100);
    expect(INSTITUTIONS.length).toBeLessThanOrEqual(150);
    const keys = INSTITUTIONS.flatMap(({ name, aliases }) => [...new Set([name, ...aliases].map(keyOf))]);
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
    for (const { name, city, state, aliases, label } of INSTITUTIONS) {
      for (const text of [name, city, state, ...aliases]) expect(text).toBe(text.trim().replace(/\s+/g, ' '));
      expect(name && city && state).toBeTruthy();
      // The limit of the profile field that keeps it.
      expect(label.length).toBeLessThanOrEqual(200);
    }
  });

  it('covers many states, and Telangana and Andhra Pradesh best', () => {
    const count = (state) => INSTITUTIONS.filter((one) => one.state === state).length;
    expect(new Set(INSTITUTIONS.map(({ state }) => state)).size).toBeGreaterThanOrEqual(28);
    const others = [...new Set(INSTITUTIONS.map(({ state }) => state))].filter((state) => !['Telangana', 'Andhra Pradesh'].includes(state));
    for (const state of ['Telangana', 'Andhra Pradesh']) expect(count(state)).toBeGreaterThan(Math.max(...others.map(count)));
  });

  it('has every kind that was asked for', () => {
    for (const [pattern, least] of [[/^Indian Institute of Technology/, 23], [/National Institute of Technology/, 30], [/Indian Institute of Information Technology|International Institute of Information Technology/, 5], [/Polytechnic/, 4], [/University/, 30], [/College/, 15]]) {
      expect(INSTITUTIONS.filter(({ name }) => pattern.test(name)).length).toBeGreaterThanOrEqual(least);
    }
  });
});

describe('the search', () => {
  it.each([
    ['iit hyd', 'Indian Institute of Technology Hyderabad'], ['NIT Warangal', 'National Institute of Technology Warangal'], ['jntu', 'Jawaharlal Nehru Technological University Hyderabad'],
    ['osmania', 'Osmania University'], ['vizag andhra', 'Andhra University'], ['Hyderabad IIT', 'Indian Institute of Technology Hyderabad'], ['  OSMANIA   univ ', 'Osmania University'],
    ['sv govt polytechnic tirupathi', 'Sri Venkateswara Government Polytechnic'], ['andhra polytechnic kakinada', 'Andhra Polytechnic'],
  ])('%s', (text, name) => {
    expect(search(text).slice(0, 8)).toContain(name);
  });

  it('finds nothing for nothing or for an unknown name', () => {
    for (const text of ['', '   ', '...', 'zzzz', 'osmania zzzz']) expect(search(text)).toEqual([]);
  });

  it('shows a registered college once, first, and with its own name', () => {
    const registered = [{ id: '1', name: 'osmania  university', city: 'Hyderabad' }, { id: '2', name: 'Dummy College', city: 'Pune' }];
    const choices = allChoices(registered);
    expect(choices).toHaveLength(INSTITUTIONS.length + 1);
    expect(choices.slice(0, 2).map(({ id }) => id)).toEqual(['1', '2']);
    expect(findChoices(choices, 'Osmania University')).toMatchObject([{ id: '1', name: 'osmania  university', label: 'osmania  university, Hyderabad' }]);
    // Its usual short name still finds it.
    expect(findChoices(allChoices([{ id: '3', name: 'Indian Institute of Technology, Hyderabad', city: 'Kandi' }]), 'IITH').map(({ id }) => id)).toEqual(['3']);
    expect(findChoices(allChoices([{ id: '4', name: 'Govt. Polytechnic', city: 'Vijayawada' }]), 'government polytechnic vijayawada').map(({ id }) => id)).toEqual(['4']);
    expect(choices.slice(2).some(({ id }) => id)).toBe(false);
  });
});

describe('a choice', () => {
  let client;
  let db;
  let neon;
  beforeAll(async () => {
    process.env.ASSESSMENT_MODE = 'demonstration';
    ({ client, db } = await createDatabase());
    globalThis.__devtrackDb = { db };
    neon = startNeonAuth(client);
  }, 60_000);
  afterAll(async () => {
    delete globalThis.__devtrackDb;
    await client.close();
  });
  const DETAILS = { name: 'Test Person', course: 'B.Tech', department: 'CSE', yearOfStudy: 1, graduationYear: 2030, acceptedVersion: TERMS_VERSION };
  async function register(choice) {
    const userId = await addUser(db, { role: null });
    const reply = await browser(await neon.cookieFor(userId)).send(profileRoute.PUT, { method: 'PUT', body: { ...DETAILS, phoneNumber: newPhone(), ...choice } });
    const [profile] = await db.select().from(userProfile).where(eq(userProfile.userId, userId));
    const [details] = await db.select().from(studentProfile).where(eq(studentProfile.userId, userId));
    return { userId, reply, profile, details };
  }

  it('from the list is only a name: no college, no membership and no new college', async () => {
    const { label } = INSTITUTIONS.reduce((a, b) => (b.label.length > a.label.length ? b : a));
    const { reply, profile, details } = await register({ unlistedCollegeName: label });
    expect(reply).toMatchObject({ status: 200, body: { collegeStatus: null } });
    expect(profile).toMatchObject({ role: 'student', collegeId: null, collegeStatus: null });
    expect(details.unlistedCollegeName).toBe(label);
    expect(await db.select().from(college)).toEqual([]);
  });

  it('of a registered college still waits for its approval, and a later registration enrols nobody', async () => {
    const [{ name, city, label }] = INSTITUTIONS;
    const early = await register({ unlistedCollegeName: label });
    const collegeId = await addCollege(db, { name, city });
    const late = await register({ collegeId });
    expect(late.profile).toMatchObject({ collegeId, collegeStatus: 'pending' });
    const [unchanged] = await db.select().from(userProfile).where(eq(userProfile.userId, early.userId));
    expect(unchanged).toEqual(early.profile);
    const staffId = await addUser(db, { role: 'staff', collegeId, permissions: ['students.view', 'students.approve'] });
    const staff = await loadActor(db, browser(await neon.cookieFor(staffId)).headers());
    expect((await listStudents(db, staff)).map(({ userId }) => userId)).toEqual([late.userId]);
  });
});
