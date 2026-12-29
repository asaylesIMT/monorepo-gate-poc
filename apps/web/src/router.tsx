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
      app="web"
      title="Demo storefront"
      headerClass="bg-gradient-to-r from-indigo-600 to-violet-600"
      nav={
        <>
          <Link to="/" activeOptions={{ exact: true }}>
            Home
          </Link>
          <Link to="/about">About</Link>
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
    <section className="rounded-2xl bg-white px-8 py-16 text-center shadow-sm ring-1 ring-slate-200">
      <p className="text-3xl font-semibold tracking-tight text-balance">Welcome to the demo storefront. Change E.</p>
    </section>
  ),
});

const secondRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/about',
  component: () => (
    <section className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
      <p className="text-lg">This app stands in for a public site.</p>
    </section>
  ),
});

const routeTree = rootRoute.addChildren([indexRoute, secondRoute]);

export function createAppRouter(history: RouterHistory) {
  return createRouter({ routeTree, history });
}
