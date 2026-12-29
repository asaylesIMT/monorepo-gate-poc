import { AppShell } from '@demo/shared';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  type RouterHistory,
} from '@tanstack/react-router';

const rootRoute = createRootRoute({
  component: () => (
    <AppShell
      app="admin"
      title="Demo admin"
      headerClass="bg-slate-800"
      nav={
        <>
          <Link to="/" activeOptions={{ exact: true }}>
            Dashboard
          </Link>
          <Link to="/users">Users</Link>
        </>
      }
    >
      <Outlet />
    </AppShell>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => (
    <section className="max-w-sm rounded-2xl border-t-4 border-slate-800 bg-white p-6 shadow-sm ring-1 ring-slate-200">
      <p className="text-2xl font-semibold tracking-tight">4 sample orders today.</p>
    </section>
  ),
});

const secondRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/users',
  component: () => (
    <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <li className="px-6 py-4 font-medium">Sample User One</li>
      <li className="px-6 py-4 font-medium">Sample User Two</li>
    </ul>
  ),
});

const routeTree = rootRoute.addChildren([indexRoute, secondRoute]);

export function createAppRouter(history: RouterHistory) {
  return createRouter({ routeTree, history });
}
