import { pierko } from 'pierko';

const instance = await pierko();

console.log(`Pierko [basic] running at http://localhost:${instance.port}`);
console.log(`  REST:    http://localhost:${instance.port}/user`);
console.log(`  Health:  http://localhost:${instance.port}/health`);
console.log(`  GraphQL: http://localhost:${instance.port}/graphql`);
