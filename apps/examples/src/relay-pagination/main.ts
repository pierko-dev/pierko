import { pierko } from 'pierko';

import { ActivityEvent, Book, Review } from './entities/models.js';

const instance = await pierko({
  db: {
    mainSource: {
      type: 'better-sqlite3',
      database: ':memory:',
      synchronize: true,
    },
  },
});

await Book.save([
  Book.create({ title: 'The Pragmatic Programmer', author: 'Andy Hunt & Dave Thomas', year: 1999 }),
  Book.create({ title: 'Domain-Driven Design', author: 'Eric Evans', year: 2003 }),
  Book.create({ title: 'Clean Code', author: 'Robert C. Martin', year: 2008 }),
  Book.create({ title: 'Designing Data-Intensive Applications', author: 'Martin Kleppmann', year: 2017 }),
  Book.create({ title: 'A Philosophy of Software Design', author: 'John Ousterhout', year: 2018 }),
  Book.create({ title: 'Effective TypeScript', author: 'Dan Vanderkam', year: 2019 }),
]);

await Review.save([
  Review.create({ bookTitle: 'Designing Data-Intensive Applications', rating: 5, comment: 'Essential reading.' }),
  Review.create({ bookTitle: 'Effective TypeScript', rating: 5, comment: 'Sharpened my type-level thinking.' }),
  Review.create({ bookTitle: 'The Pragmatic Programmer', rating: 4, comment: 'Timeless engineering advice.' }),
]);

await ActivityEvent.save([
  ActivityEvent.create({ kind: 'book.added', summary: 'Added Effective TypeScript' }),
  ActivityEvent.create({ kind: 'review.posted', summary: '5-star review on DDIA' }),
  ActivityEvent.create({ kind: 'book.archived', summary: 'Updated catalog metadata' }),
]);

console.log(`Pierko [relay-pagination] running at http://localhost:${instance.port}`);
console.log(`  Books:    http://localhost:${instance.port}/book?first=2`);
console.log(`  Reviews:  http://localhost:${instance.port}/review?first=2&includeTotal=false`);
console.log(`  Activity: http://localhost:${instance.port}/activity-event?first=2`);
console.log(`  GraphQL:  http://localhost:${instance.port}/graphql`);
