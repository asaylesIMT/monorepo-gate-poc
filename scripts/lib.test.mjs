import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { affectedApps, appKey, appsNotDeployed } from './lib.mjs';

let repo;
let base;

const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();

function commit(files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), content);
  }
  git('add', '-A');
  git('commit', '-qm', 'change');
  return git('rev-parse', 'HEAD');
}

function changeFromBase(files) {
  git('reset', '-q', '--hard', base);
  return affectedApps(base, commit(files), repo);
}

before(() => {
  repo = mkdtempSync(join(tmpdir(), 'affected-'));
  git('init', '-q');
  git('config', 'user.name', 'test');
  git('config', 'user.email', 'test@example.com');
  git('config', 'commit.gpgsign', 'false');
  base = commit({
    'apps/web/a': '1',
    'apps/admin/a': '1',
    'packages/shared/a': '1',
    'package.json': '{}',
    'package-lock.json': '{}',
    'tsconfig.base.json': '{}',
    '.nvmrc': '22',
  });
});

after(() => rmSync(repo, { recursive: true, force: true }));

test('a change in one app selects only that app', () => {
  assert.deepEqual(changeFromBase({ 'apps/web/a': '2' }), ['web']);
});

test('shared code, lockfile and root config select every app', () => {
  for (const path of ['packages/shared/a', 'package-lock.json', 'package.json', 'tsconfig.base.json', '.nvmrc']) {
    assert.deepEqual(changeFromBase({ [path]: 'changed' }), ['web', 'admin'], path);
  }
});

test('docs select nothing', () => {
  assert.deepEqual(changeFromBase({ 'README.md': 'docs' }), []);
});

test('a missing base selects every app', () => {
  for (const missing of [undefined, '', '0'.repeat(40)]) {
    assert.deepEqual(affectedApps(missing, base, repo), ['web', 'admin']);
  }
});

test('the key depends on content, not on the commit', () => {
  git('reset', '-q', '--hard', base);
  const docsOnly = commit({ 'README.md': 'docs' });
  assert.equal(appKey(docsOnly, 'web', repo), appKey(base, 'web', repo));
});

test('an unknown head is an error', () => {
  assert.throws(() => appKey('0'.repeat(40), 'web', repo), /not a commit/);
});

test('an app missing from UAT or production at this content is picked up', () => {
  git('reset', '-q', '--hard', base);
  const env = (app, key = appKey(base, app, repo)) => JSON.stringify({ key });
  const state = commit({
    'uat/web/env.json': env('web'),
    'prod/web/env.json': env('web'),
    'uat/admin/env.json': env('admin'),
    'prod/admin/env.json': env('admin', 'older'),
  });
  git('update-ref', 'refs/remotes/origin/site-state', state);

  assert.deepEqual(appsNotDeployed(base, repo), ['admin']);
});
