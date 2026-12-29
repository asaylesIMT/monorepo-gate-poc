import { useEffect, useState } from 'react';
import { loadEnv, type DeployEnv } from './env';

// Whole class names, so Tailwind can find them in the source.
const BADGES: Record<string, string> = {
  local: 'bg-slate-600 text-white',
  uat: 'bg-amber-400 text-amber-950',
  production: 'bg-emerald-500 text-emerald-950',
};

export function VersionFooter({ app }: { app: string }) {
  const [env, setEnv] = useState<DeployEnv>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadEnv().then(setEnv, () => setFailed(true));
  }, []);

  let version = 'checking version…';
  if (failed) version = 'version unknown';
  if (env) {
    version = [
      `commit ${env.commit.slice(0, 7)}`,
      `deployed ${env.deployedAt}`,
      `db schema ${env.schemaVersion}`,
    ].join(' · ');
  }

  return (
    <footer className="border-t border-slate-800 bg-slate-900 text-slate-200">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-4 gap-y-2 px-6 py-4">
        {env && (
          <span
            className={`rounded-full px-4 py-1 font-bold tracking-widest uppercase ${BADGES[env.environment] ?? 'bg-slate-200 text-slate-900'}`}
          >
            {env.environment}
          </span>
        )}
        <small className="font-mono text-sm">
          {app} · {version}
        </small>
      </div>
    </footer>
  );
}
