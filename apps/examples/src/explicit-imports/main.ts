import { pierko } from 'pierko';

import { Task } from './task.entity.js';
import { TaskResolver } from './task.resolver.js';

const instance = await pierko({
  db: {
    entities: [Task],
    mainSource: {
      type: 'better-sqlite3',
      database: ':memory:',
      synchronize: true,
    },
  },
  router: {
    resolvers: [TaskResolver],
    rest: {
      basePath: '/api/v1',
    },
  },
  defaults: {
    conventions: {
      mutationMethods: {
        add: 'POST',
        replace: 'PUT',
        archive: 'POST',
        update: false,
      },
      queryKeywords: ['fetch', 'search'],
      queryParamMethods: ['GET'],
      inferIdPath: false,
    },
  },
});

await Task.save([
  Task.create({ title: 'Configure explicit imports', done: true, archived: false }),
  Task.create({ title: 'Customize REST conventions', done: false, archived: false }),
]);

console.log(`Pierko [explicit-imports] running at http://localhost:${instance.port}`);
console.log(`  REST:    http://localhost:${instance.port}/api/v1/task`);
console.log(`  GraphQL: http://localhost:${instance.port}/graphql`);
