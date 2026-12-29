export interface DeployEnv {
  environment: string;
  commit: string;
  deployedAt: string;
  schemaVersion: number;
}

export async function loadEnv(): Promise<DeployEnv> {
  // Relative, so each deployed folder reads its own file.
  const response = await fetch('./env.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`env.json: ${response.status}`);
  return response.json();
}
