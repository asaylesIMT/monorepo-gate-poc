import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VersionFooter } from './VersionFooter';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('shows the deployed version from env.json', async () => {
  const env = {
    environment: 'uat',
    commit: 'abcdef1234567',
    deployedAt: '2030-01-01T00:00:00Z',
    schemaVersion: 2,
  };
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(env)));

  render(<VersionFooter app="web" />);

  expect(await screen.findByText(/web · commit abcdef1 ·.*schema 2/)).toBeDefined();
  expect(screen.getByText('uat')).toBeDefined();
});
