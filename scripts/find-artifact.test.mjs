import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidates, isPushToMainRun } from './find-artifact.mjs';

const now = Date.parse('2030-01-01T00:00:00Z');
const artifact = (id, overrides = {}, run = {}) => ({
  id,
  expired: false,
  created_at: '2029-12-01T00:00:00Z',
  expires_at: '2030-03-01T00:00:00Z',
  workflow_run: { head_branch: 'main', repository_id: 1, head_repository_id: 1, ...run },
  ...overrides,
});

test('only unexpired artifacts from this repo on main are candidates, newest first', () => {
  const found = candidates(
    [
      artifact(1),
      artifact(2, { created_at: '2029-12-02T00:00:00Z' }),
      artifact(3, { expired: true }),
      artifact(4, {}, { head_repository_id: 2 }),
      artifact(5, {}, { head_branch: 'feature' }),
      artifact(6, { expires_at: '2030-01-10T00:00:00Z' }),
    ],
    1,
    35,
    now,
  );
  assert.deepEqual(found.map((a) => a.id), [2, 1]);
});

test('only push runs of ci.yml count', () => {
  const path = '.github/workflows/ci.yml';
  assert.equal(isPushToMainRun({ event: 'push', path }), true);
  assert.equal(isPushToMainRun({ event: 'pull_request', path }), false);
  assert.equal(isPushToMainRun({ event: 'push', path: '.github/workflows/other.yml' }), false);
});
