import { pierko } from 'pierko';

const instance = await pierko();

console.log(`Pierko [transports-and-rest] running at http://localhost:${instance.port}`);
console.log(`  REST:    http://localhost:${instance.port}/articles`);
console.log(`  GraphQL: http://localhost:${instance.port}/graphql`);
