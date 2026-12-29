// Writes one app's folder on the site-state branch. Settings come from the environment.
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ENVIRONMENTS = { uat: 'uat', prod: 'production' };
const BRANCH = 'site-state';
const REMOTE = `refs/remotes/origin/${BRANCH}`;

const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const fetch = (cwd) => git(cwd, 'fetch', '-q', 'origin', `+refs/heads/${BRANCH}:${REMOTE}`);

export function highestMigration(cwd, commit) {
  const names = git(cwd, 'ls-tree', '--name-only', commit, 'db/migrations/').split('\n');
  return Math.max(0, ...names.map((name) => Number(/(\d+)_[^/]*\.sql$/.exec(name)?.[1] ?? 0)));
}

export function updateState({ repoDir, target, app, dist, commit, key, digest, attempts = 5 }) {
  if (!ENVIRONMENTS[target]) throw new Error(`unknown target: ${target}`);
  const migration = highestMigration(repoDir, commit);
  const tree = mkdtempSync(join(tmpdir(), 'site-state-'));
  fetch(repoDir);
  git(repoDir, 'worktree', 'add', '-q', '--detach', tree, REMOTE);
  try {
    for (let attempt = 1; ; attempt++) {
      // Start from the remote tip each time: a rebase cannot merge two deploys of one folder.
      fetch(repoDir);
      git(tree, 'reset', '-q', '--hard', REMOTE);

      const schemaFile = join(tree, target, 'schema.json');
      const recorded = existsSync(schemaFile) ? JSON.parse(readFileSync(schemaFile, 'utf8')).schemaVersion : 0;
      // Only UAT migrates on deploy. Production's schema moves with a release.
      const schemaVersion = target === 'uat' ? migration : recorded;
      writeFileSync(schemaFile, `${JSON.stringify({ schemaVersion })}\n`);

      const folder = join(tree, target, app);
      rmSync(folder, { recursive: true, force: true });
      cpSync(dist, folder, { recursive: true });
      const env = {
        environment: ENVIRONMENTS[target],
        commit,
        deployedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
        schemaVersion,
        key,
        artifactDigest: digest,
      };
      writeFileSync(join(folder, 'env.json'), `${JSON.stringify(env, null, 2)}\n`);

      git(tree, 'add', '-A');
      git(tree, '-c', 'user.name=github-actions[bot]',
        '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
        'commit', '-q', '-m', `deploy ${app} to ${ENVIRONMENTS[target]} at ${commit.slice(0, 7)}`);
      try {
        git(tree, 'push', '-q', 'origin', `HEAD:${BRANCH}`);
        return { ...env, pendingMigration: migration > schemaVersion ? migration : undefined };
      } catch (error) {
        if (attempt >= attempts) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.random() * 3000);
      }
    }
  } finally {
    git(repoDir, 'worktree', 'remove', '--force', tree);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { TARGET, APP, DIST, KEY, DIGEST, GITHUB_SHA, GITHUB_STEP_SUMMARY } = process.env;
  const result = updateState({
    repoDir: process.cwd(), target: TARGET, app: APP, dist: DIST, commit: GITHUB_SHA, key: KEY, digest: DIGEST,
  });
  console.log(result);
  if (result.pendingMigration) {
    const warning = `Migration ${result.pendingMigration} is not recorded for production (schema ${result.schemaVersion}). Run release.yml.`;
    console.log(`::warning::${warning}`);
    if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${warning}\n`);
  }
}
