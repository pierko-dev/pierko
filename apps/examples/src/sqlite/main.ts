import { fileURLToPath } from 'node:url';

import { pierko } from 'pierko';

const appDbPath = fileURLToPath(new URL('./data/app.sqlite', import.meta.url));
const analyticsDbPath = fileURLToPath(new URL('./data/analytics.sqlite', import.meta.url));

const instance = await pierko({
  db: {
    mainSource: {
      type: 'better-sqlite3',
      database: appDbPath,
      synchronize: true,
    },
    additionalSources: [
      {
        name: 'analytics',
        type: 'better-sqlite3',
        database: analyticsDbPath,
        synchronize: true,
      },
    ],
  },
});

console.log(`Pierko [sqlite] running at http://localhost:${instance.port}`);
console.log(`  Authors:   http://localhost:${instance.port}/author`);
console.log(`  Posts:     http://localhost:${instance.port}/post`);
console.log(`  Analytics: http://localhost:${instance.port}/analytics/page-views`);
console.log(`  GraphQL:   http://localhost:${instance.port}/graphql`);
