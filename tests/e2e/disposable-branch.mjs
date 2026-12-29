/**
 * Creates a Neon branch for one test run and deletes it afterwards.
 *
 * Tests get their database address only from here, so they cannot be pointed at `dev`, `production` or any other
 * existing branch: no address or branch name is accepted from outside. The branch comes from `dev`, never from
 * `production`, so real student data is never copied. If a run is interrupted, Neon deletes the branch within a day.
 */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const PARENT = 'dev';
const PREFIX = 'e2e-';
const DAY = 24 * 60 * 60 * 1000;

const { projectId } = JSON.parse(readFileSync('.neon', 'utf8'));
assert.match(projectId ?? '', /^[a-z0-9-]+$/, '.neon names no project; run `neon checkout dev`');

// Every value placed in a command is checked against a strict pattern first.
const neon = (command) => execSync(`neon ${command} --project-id ${projectId}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const listBranches = () => JSON.parse(neon('branches list -o json'));

/** The computer name in a Neon address, which is unique to a branch. */
export const endpoint = (url) => new URL(url).hostname.split('.')[0].replace(/-pooler$/, '');

/** Throws unless this is a branch that this run created and that Neon will delete by itself. Exported for its tests. */
export function assertDisposable(branch, createdId, existingIds) {
  assert(branch, 'the branch was not found');
  assert.equal(branch.id, createdId, 'not the branch created by this run');
  assert(!existingIds.includes(branch.id), 'the branch existed before this run');
  assert(branch.name.startsWith(PREFIX), `the branch name must start with ${PREFIX}`);
  assert(!branch.default && !branch.primary, 'the default branch is never disposable');
  assert(!branch.protected, 'a protected branch is never disposable');
  assert(Date.parse(branch.expires_at) - Date.now() <= DAY, 'the branch must expire within a day');
}

export async function withDisposableBranch(run) {
  const before = listBranches();
  assert(before.some((branch) => branch.name === PARENT), `there is no ${PARENT} branch`);
  const name = `${PREFIX}${randomBytes(6).toString('hex')}`;
  const expires = new Date(Date.now() + DAY - 60_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const { branch: created } = JSON.parse(neon(`branches create --name ${name} --parent ${PARENT} --expires-at ${expires} -o json`));
  assert.match(created.id, /^br-[a-z0-9-]+$/);
  assert(!before.some((branch) => branch.id === created.id));
  try {
    // Ask Neon again instead of trusting the reply.
    assertDisposable(listBranches().find((branch) => branch.id === created.id), created.id, before.map((branch) => branch.id));
    const direct = neon(`connection-string ${created.id}`);
    const pooled = neon(`connection-string ${created.id} --pooled`);
    assert.equal(endpoint(direct), endpoint(pooled));
    for (const other of before) assert.notEqual(endpoint(neon(`connection-string ${other.id}`)), endpoint(direct), `the address belongs to ${other.name}`);
    return await run({ name, direct, pooled });
  } finally {
    neon(`branches delete ${created.id}`);
    console.log(`Deleted ${name}.`);
  }
}
