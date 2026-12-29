import { useEffect, useState } from 'react';
import { loadEnv, type DeployEnv } from './env';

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
      env.environment,
      `commit ${env.commit.slice(0, 7)}`,
      `deployed ${env.deployedAt}`,
      `db schema ${env.schemaVersion}`,
    ].join(' · ');
  }

  return (
    <footer>
      <small>
        {app} · {version}
      </small>
    </footer>
  );
}
