// Usage: node scripts/find-artifact.mjs <name> [minimum days before expiry]
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DAY = 24 * 60 * 60 * 1000;

// A fork's pull request can upload any artifact name, so trust only push-to-main runs of this repo.
export function isFromThisRepoMain(artifact, repositoryId) {
  const run = artifact.workflow_run;
  return (
    run?.head_branch === 'main' &&
    run.repository_id === repositoryId &&
    run.head_repository_id === repositoryId
  );
}

export function isPushToMainRun(run) {
  return run.event === 'push' && run.path.split('@')[0] === '.github/workflows/ci.yml';
}

export function candidates(artifacts, repositoryId, minDays, now = Date.now()) {
  return artifacts
    .filter((a) => !a.expired && Date.parse(a.expires_at) - now > minDays * DAY)
    .filter((a) => isFromThisRepoMain(a, repositoryId))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

function api(path) {
  return JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8' }));
}

function find(name, minDays) {
  const repo = process.env.GITHUB_REPOSITORY;
  const repositoryId = Number(process.env.GITHUB_REPOSITORY_ID);
  const { artifacts } = api(`repos/${repo}/actions/artifacts?per_page=100&name=${encodeURIComponent(name)}`);
  return candidates(artifacts, repositoryId, minDays).find((a) =>
    isPushToMainRun(api(`repos/${repo}/actions/runs/${a.workflow_run.id}`)),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, minDays = '0'] = process.argv.slice(2);
  const artifact = find(name, Number(minDays));
  const lines = artifact
    ? `found=true\nartifact_id=${artifact.id}\nrun_id=${artifact.workflow_run.id}\ndigest=${artifact.digest}`
    : 'found=false';
  console.log(`${name}\n${lines}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines}\n`);
}
