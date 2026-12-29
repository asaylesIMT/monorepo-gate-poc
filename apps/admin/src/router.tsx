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
      <h1>Demo admin</h1>
      <nav>
        <Link to="/">Dashboard</Link> | <Link to="/users">Users</Link>
      </nav>
      <main>
        <Outlet />
      </main>
      <VersionFooter app="admin" />
    </>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => <p>4 sample orders today.</p>,
});

const secondRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/users',
  component: () => (
    <ul>
      <li>Sample User One</li>
      <li>Sample User Two</li>
    </ul>
  ),
});

const routeTree = rootRoute.addChildren([indexRoute, secondRoute]);

export function createAppRouter(history: RouterHistory) {
  return createRouter({ routeTree, history });
}
