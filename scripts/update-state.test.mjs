import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { raiseSchema, updateState } from './update-state.mjs';

let root;
let origin;
let repo;
let dist;
let commit;

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const show = (path) => git(origin, 'show', `site-state:${path}`);
const deploy = (target, app, key, options) =>
  updateState({ repoDir: repo, target, app, dist, commit, key, digest: 'sha256:test', ...options });

before(() => {
  root = mkdtempSync(join(tmpdir(), 'state-'));
  origin = join(root, 'origin.git');
  repo = join(root, 'repo');
  dist = join(root, 'dist');
  git(root, 'init', '-q', '--bare', origin);
  git(root, 'clone', '-q', origin, repo);
  git(repo, 'config', 'user.name', 'test');
  git(repo, 'config', 'user.email', 'test@example.com');
  git(repo, 'config', 'commit.gpgsign', 'false');

  for (const target of ['uat', 'prod']) {
    mkdirSync(join(repo, target), { recursive: true });
    writeFileSync(join(repo, target, 'schema.json'), '{"schemaVersion":0}');
  }
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', 'state');
  git(repo, 'push', '-q', 'origin', 'HEAD:site-state');

  mkdirSync(join(repo, 'db/migrations'), { recursive: true });
  writeFileSync(join(repo, 'db/migrations/0002_x.sql'), '-- x');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', 'code');
  commit = git(repo, 'rev-parse', 'HEAD');

  mkdirSync(dist);
  writeFileSync(join(dist, 'index.html'), 'built');
  writeFileSync(join(dist, 'env.json'), '{"environment":"local"}');
});

after(() => rmSync(root, { recursive: true, force: true }));

test('uat takes the schema of the deployed commit', () => {
  deploy('uat', 'web', 'k1');

  assert.equal(show('uat/web/index.html'), 'built');
  const env = JSON.parse(show('uat/web/env.json'));
  assert.equal(env.environment, 'uat');
  assert.equal(env.commit, commit);
  assert.equal(env.schemaVersion, 2);
  assert.equal(env.key, 'k1');
});

test('production keeps its recorded schema and reports the gap', () => {
  const result = deploy('prod', 'web', 'k1');

  assert.equal(result.schemaVersion, 0);
  assert.equal(result.pendingMigration, 2);
  assert.equal(JSON.parse(show('uat/web/env.json')).key, 'k1');
});

test('a release raises the production schema and a rollback never lowers it', () => {
  assert.deepEqual(raiseSchema({ repoDir: repo, commit }), { from: 0, to: 2 });
  const older = git(repo, 'rev-parse', 'HEAD~1');

  assert.deepEqual(raiseSchema({ repoDir: repo, commit: older }), { from: 2, to: 2 });
  assert.equal(JSON.parse(show('prod/schema.json')).schemaVersion, 2);
});

test('production refuses a build UAT has moved past, unless rolling back', () => {
  assert.throws(() => deploy('prod', 'web', 'old'), /superseded/);
  assert.equal(JSON.parse(show('prod/web/env.json')).key, 'k1');

  deploy('prod', 'web', 'old', { rollback: true });
  assert.equal(JSON.parse(show('prod/web/env.json')).key, 'old');
});

test('uat refuses a commit older than the one it has', () => {
  const older = git(repo, 'rev-parse', `${commit}~1`);

  assert.throws(() => deploy('uat', 'web', 'k0', { commit: older }), /superseded/);
  assert.equal(JSON.parse(show('uat/web/env.json')).key, 'k1');
});

test('a rejected push is retried from the remote tip', () => {
  const marker = join(origin, 'rejected-once').replaceAll('\\', '/');
  const hook = join(origin, 'hooks/pre-receive');
  writeFileSync(hook, `#!/bin/sh\n[ -f "${marker}" ] && exit 0\ntouch "${marker}"\nexit 1\n`);
  chmodSync(hook, 0o755);

  deploy('uat', 'admin', 'k2');

  assert.equal(JSON.parse(show('uat/admin/env.json')).key, 'k2');
  assert.equal(JSON.parse(show('uat/web/env.json')).key, 'k1');
});
