import { pierko } from 'pierko';

const url = process.env.DATABASE_URL ?? 'postgres://pierko:pierko@localhost:5432/pierko_examples';

const instance = await pierko({
  db: {
    // These match Pierko's built-in PostgreSQL defaults and are shown explicitly
    // to illustrate how `defaultColumnTypes` can be customized per project.
    defaultColumnTypes: {
      date: 'timestamptz',
      json: 'jsonb',
      array: 'native',
    },
    mainSource: {
      type: 'postgres',
      url,
      synchronize: true,
    },
  },
});

console.log(`Pierko [postgres] running at http://localhost:${instance.port}`);
console.log(`  Categories: http://localhost:${instance.port}/category`);
console.log(`  Products:   http://localhost:${instance.port}/product`);
console.log(`  GraphQL:    http://localhost:${instance.port}/graphql`);
