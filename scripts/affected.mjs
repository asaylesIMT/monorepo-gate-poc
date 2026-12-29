import { appendFileSync } from 'node:fs';
import { affectedApps, appKey, APPS, appsNotDeployed } from './lib.mjs';

// base is a commit, or --deployed to compare with UAT and production.
const [base, head = 'HEAD'] = process.argv.slice(2);

const lines = [
  `apps=${JSON.stringify(base === '--deployed' ? appsNotDeployed(head) : affectedApps(base, head))}`,
  `keys=${JSON.stringify(Object.fromEntries(APPS.map((app) => [app, appKey(head, app)])))}`,
].join('\n');

console.log(lines);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines}\n`);
