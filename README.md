# monorepo-gate-poc

A demo of change detection, build-once artifacts and approval-gated deploys in GitHub Actions.
All data is fake, and the SQL under `db/migrations` is never run.

```
npm ci
npm test
npm run build
node --test scripts/*.test.mjs
```
