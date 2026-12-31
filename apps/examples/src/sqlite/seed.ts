import { mkdir, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createPierkoApp } from 'pierko';

import { PageView } from './entities/analytics/page-view.js';
import { Author } from './entities/author.js';
import { Post } from './entities/post.js';
import { Profile } from './entities/profile.js';
import { Tag } from './entities/tag.js';

const currentDir = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(currentDir, '../../src/sqlite/data');
const appDbPath = resolve(dataDir, 'app.sqlite');
const analyticsDbPath = resolve(dataDir, 'analytics.sqlite');

await mkdir(dataDir, { recursive: true });
await Promise.all([rm(appDbPath, { force: true }), rm(analyticsDbPath, { force: true })]);

await createPierkoApp({
  db: {
    entities: [Author, Profile, Post, Tag],
    mainSource: {
      type: 'better-sqlite3',
      database: appDbPath,
      synchronize: true,
    },
    additionalSources: [
      {
        name: 'analytics',
        entities: [PageView],
        type: 'better-sqlite3',
        database: analyticsDbPath,
        synchronize: true,
      },
    ],
  },
  router: {
    resolvers: [],
    rest: false,
    graphql: false,
  },
});

const [tsTag, graphqlTag, sqliteTag] = await Tag.save([
  Tag.create({ slug: 'typescript', label: 'TypeScript' }),
  Tag.create({ slug: 'graphql', label: 'GraphQL' }),
  Tag.create({ slug: 'sqlite', label: 'SQLite' }),
]);

const [ada, sam] = await Author.save([
  Author.create({
    name: 'Ada Lovelace',
    email: 'ada@pierko.dev',
    profile: Profile.create({ bio: 'Analytical Engine enthusiast.', website: 'https://pierko.dev' }),
  }),
  Author.create({
    name: 'Sam Rivera',
    email: 'sam@pierko.dev',
    profile: Profile.create({ bio: 'Building lightweight TypeScript backends.' }),
  }),
]);

const [firstPost, secondPost, archivedPost] = await Post.save([
  Post.create({
    title: 'Getting Started with Pierko',
    body: 'Zero-boilerplate REST + GraphQL APIs with TypeORM.',
    published: true,
    author: ada,
    tags: [tsTag, graphqlTag],
  }),
  Post.create({
    title: 'Multi-Database SQLite Patterns',
    body: 'Keep analytics isolated in an additional DataSource.',
    published: true,
    author: sam,
    tags: [tsTag, sqliteTag],
  }),
  Post.create({
    title: 'Draft: Legacy Notes',
    body: 'This post is soft-deleted in the seed data.',
    published: false,
    author: sam,
    tags: [sqliteTag],
  }),
]);

await archivedPost.delete();

await PageView.save([
  PageView.create({ postId: firstPost.id, path: `/post/${firstPost.id}`, referrer: 'https://github.com' }),
  PageView.create({ postId: firstPost.id, path: `/post/${firstPost.id}`, referrer: 'https://news.ycombinator.com' }),
  PageView.create({ postId: secondPost.id, path: `/post/${secondPost.id}`, referrer: null }),
]);

console.log(`Seeded SQLite databases in ${dataDir}:`);
console.log(`  - ${appDbPath}`);
console.log(`  - ${analyticsDbPath}`);
process.exit(0);
