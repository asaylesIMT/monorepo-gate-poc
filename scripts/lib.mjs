import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

export const APPS = ['web', 'admin'];

const SHARED_INPUTS = [
  'packages/shared',
  'package-lock.json',
  'package.json',
  'tsconfig.base.json',
  '.nvmrc',
];

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function objectId(rev, path, cwd) {
  try {
    return git(['rev-parse', '--verify', `${rev}:${path}`], cwd);
  } catch {
    return 'missing';
  }
}

export function isCommit(rev, cwd) {
  try {
    git(['rev-parse', '--verify', `${rev}^{commit}`], cwd);
    return true;
  } catch {
    return false;
  }
}

export function appKey(rev, app, cwd) {
  if (!isCommit(rev, cwd)) throw new Error(`not a commit: ${rev}`);
  const ids = [`apps/${app}`, ...SHARED_INPUTS].map((path) => `${path} ${objectId(rev, path, cwd)}`);
  return createHash('sha256').update(ids.join('\n')).digest('hex').slice(0, 16);
}

export function affectedApps(base, head, cwd) {
  if (!base || !isCommit(base, cwd)) return [...APPS];
  return APPS.filter((app) => appKey(base, app, cwd) !== appKey(head, app, cwd));
}

function deployedKey(target, app, cwd) {
  try {
    return JSON.parse(git(['show', `refs/remotes/origin/site-state:${target}/${app}/env.json`], cwd)).key;
  } catch {
    return undefined;
  }
}

// Comparing with what is deployed, not the previous commit, picks up an app an earlier run left behind.
export function appsNotDeployed(head, cwd) {
  return APPS.filter((app) => {
    const key = appKey(head, app, cwd);
    return ['uat', 'prod'].some((target) => deployedKey(target, app, cwd) !== key);
  });
}
