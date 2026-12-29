import { VersionFooter } from '@demo/shared';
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
    <>
      <h1>Demo storefront</h1>
      <nav>
        <Link to="/">Home</Link> | <Link to="/about">About</Link>
      </nav>
      <main>
        <Outlet />
      </main>
      <VersionFooter app="web" />
    </>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => <p>Welcome to the demo storefront. New items weekly.</p>,
});

const secondRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/about',
  component: () => <p>This app stands in for a public site.</p>,
});

const routeTree = rootRoute.addChildren([indexRoute, secondRoute]);

export function createAppRouter(history: RouterHistory) {
  return createRouter({ routeTree, history });
}
