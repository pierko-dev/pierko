import { index, route, type RouteConfig } from '@react-router/dev/routes';

import { DOCS_ROUTE, SEARCH_ROUTE } from './consts';

export default [
  index('routes/home.tsx'),
  route(`${DOCS_ROUTE}/*`, 'routes/docs.tsx'),
  route(SEARCH_ROUTE, 'routes/search.ts'),
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig;
