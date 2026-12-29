import { appendFileSync } from 'node:fs';
import { affectedApps, appKey, APPS, appsBehindUat } from './lib.mjs';

// base is a commit, or --uat to compare with what UAT has.
const [base, head = 'HEAD'] = process.argv.slice(2);

const lines = [
  `apps=${JSON.stringify(base === '--uat' ? appsBehindUat(head) : affectedApps(base, head))}`,
  `keys=${JSON.stringify(Object.fromEntries(APPS.map((app) => [app, appKey(head, app)])))}`,
].join('\n');

console.log(lines);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines}\n`);
