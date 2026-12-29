import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { createAppRouter } from './router';

afterEach(cleanup);

it('navigates between its two routes', async () => {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ['/'] }));
  render(<RouterProvider router={router} />);

  fireEvent.click(await screen.findByRole('link', { name: 'About' }));

  expect(await screen.findByText('This app stands in for a public site.')).toBeDefined();
});
