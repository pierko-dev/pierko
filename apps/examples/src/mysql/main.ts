import { pierko } from 'pierko';

const instance = await pierko({
  db: {
    // MySQL defaults to `{ date: 'datetime', json: 'json', array: 'json' }`.
    // Here we override `array` to `'simple-array'` while keeping `datetime` and native `json`.
    defaultColumnTypes: {
      date: 'datetime',
      json: 'json',
      array: 'simple-array',
    },
    mainSource: {
      type: 'mysql',
      host: process.env.MYSQL_HOST ?? '127.0.0.1',
      port: Number(process.env.MYSQL_PORT ?? 3306),
      username: process.env.MYSQL_USER ?? 'pierko',
      password: process.env.MYSQL_PASSWORD ?? 'pierko',
      database: process.env.MYSQL_DATABASE ?? 'pierko_examples',
      synchronize: true,
    },
  },
});

console.log(`Pierko [mysql] running at http://localhost:${instance.port}`);
console.log(`  Events:  http://localhost:${instance.port}/event`);
console.log(`  GraphQL: http://localhost:${instance.port}/graphql`);
