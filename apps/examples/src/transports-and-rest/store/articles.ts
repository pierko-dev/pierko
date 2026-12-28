import { Article } from '../objects/article.js';

export const articles = new Map<string, Article>([
  [
    'art-1',
    Article.create({
      id: 'art-1',
      slug: 'hello-pierko',
      title: 'Hello Pierko',
      body: 'Define actions once and serve both REST and GraphQL.',
      published: true,
    }),
  ],
  [
    'art-2',
    Article.create({
      id: 'art-2',
      slug: 'rest-bindings-deep-dive',
      title: 'REST Bindings Deep Dive',
      body: 'Bind path params, query params, headers, and bodies declaratively.',
      published: false,
    }),
  ],
]);
