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

const readSchema = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).schemaVersion : 0);
const writeSchema = (file, schemaVersion) => writeFileSync(file, `${JSON.stringify({ schemaVersion })}\n`);

// change(tree) edits a checkout of site-state and returns { message, result }. No message, no commit.
function commitState(repoDir, change, attempts = 5) {
  const tree = mkdtempSync(join(tmpdir(), 'site-state-'));
  fetch(repoDir);
  git(repoDir, 'worktree', 'add', '-q', '--detach', tree, REMOTE);
  try {
    for (let attempt = 1; ; attempt++) {
      // Start from the remote tip each time: a rebase cannot merge two deploys of one folder.
      fetch(repoDir);
      git(tree, 'reset', '-q', '--hard', REMOTE);
      const { message, result } = change(tree);
      if (!message) return result;
      git(tree, 'add', '-A');
      git(tree, '-c', 'user.name=github-actions[bot]',
        '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
        'commit', '-q', '-m', message);
      try {
        git(tree, 'push', '-q', 'origin', `HEAD:${BRANCH}`);
        return result;
      } catch (error) {
        if (attempt >= attempts) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.random() * 3000);
      }
    }
  } finally {
    git(repoDir, 'worktree', 'remove', '--force', tree);
  }
}

function isAncestor(repoDir, older, newer) {
  try {
    git(repoDir, 'merge-base', '--is-ancestor', older, newer);
    return true;
  } catch (error) {
    if (error.status === 1) return false;
    throw error;
  }
}

// Stops a run that was approved or re-run late from replacing newer code.
function assertNotSuperseded({ repoDir, tree, target, app, commit, key }) {
  const file = join(tree, 'uat', app, 'env.json');
  const uat = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
  if (target === 'prod' && uat?.key !== key) {
    throw new Error(`superseded: UAT has ${app} ${uat?.key ?? 'nothing'}, not ${key}`);
  }
  if (target === 'uat' && uat && uat.commit !== commit && isAncestor(repoDir, commit, uat.commit)) {
    throw new Error(`superseded: UAT already has ${app} from the newer commit ${uat.commit.slice(0, 7)}`);
  }
}

export function updateState({ repoDir, target, app, dist, commit, key, digest, rollback = false }) {
  if (!ENVIRONMENTS[target]) throw new Error(`unknown target: ${target}`);
  const migration = highestMigration(repoDir, commit);
  return commitState(repoDir, (tree) => {
    if (!rollback) assertNotSuperseded({ repoDir, tree, target, app, commit, key });
    const schemaFile = join(tree, target, 'schema.json');
    // Only UAT migrates on deploy. Production's schema moves with a release.
    const schemaVersion = target === 'uat' ? migration : readSchema(schemaFile);
    writeSchema(schemaFile, schemaVersion);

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
    return {
      message: `deploy ${app} to ${ENVIRONMENTS[target]} at ${commit.slice(0, 7)}`,
      result: { ...env, pendingMigration: migration > schemaVersion ? migration : undefined },
    };
  });
}

// Stands in for running migrations. It never lowers the version: rollback leaves the database alone.
export function raiseSchema({ repoDir, commit }) {
  const migration = highestMigration(repoDir, commit);
  return commitState(repoDir, (tree) => {
    const schemaFile = join(tree, 'prod', 'schema.json');
    const from = readSchema(schemaFile);
    if (migration <= from) return { result: { from, to: from } };
    writeSchema(schemaFile, migration);
    return { message: `record production schema ${migration}`, result: { from, to: migration } };
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { TARGET, APP, DIST, KEY, DIGEST, COMMIT, ROLLBACK, GITHUB_STEP_SUMMARY } = process.env;
  const repoDir = process.cwd();
  const report = (line) => {
    console.log(line);
    if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${line}\n`);
  };

  if (process.argv[2] === 'raise-schema') {
    const { from, to } = raiseSchema({ repoDir, commit: COMMIT });
    report(from === to ? `Production schema stays at ${from}.` : `Production schema ${from} -> ${to}.`);
  } else {
    let result;
    try {
      result = updateState({
        repoDir, target: TARGET, app: APP, dist: DIST, commit: COMMIT, key: KEY, digest: DIGEST,
        rollback: ROLLBACK === 'true',
      });
    } catch (error) {
      report(`::error::${error.message}`);
      process.exit(1);
    }
    console.log(result);
    if (result.pendingMigration) {
      report(`::warning::Migration ${result.pendingMigration} is not recorded for production (schema ${result.schemaVersion}). Run release.yml.`);
    }
  }
}
