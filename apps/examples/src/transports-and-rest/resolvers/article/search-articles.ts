import { Action, Property, WithDescription, WithGraphQL, WithPath } from 'pierko';

import { Article } from '../../objects/article.js';
import { articles } from '../../store/articles.js';

/**
 * Demonstrates `WithGraphQL({ input: { name, argName, nullable } })` on a query:
 * GraphQL exposes `searchArticles(filter: ArticleSearchInput): [Article!]!`,
 * while REST keeps flat query parameters (`GET /articles/search?query=...&published=true`).
 */
export class SearchArticlesAction extends Action(
  () => [Article],
  WithPath('/search'),
  WithGraphQL({ operation: 'query', input: { name: 'ArticleSearchInput', argName: 'filter', nullable: true } }),
  WithDescription('Searches articles with a wrapped GraphQL input object and flat REST query params.'),
) {
  @Property(() => String, { nullable: true })
  query?: string | null;

  @Property(() => Boolean, { nullable: true })
  published?: boolean | null;

  handle() {
    const needle = this.query?.trim().toLowerCase();

    return [...articles.values()].filter((article) => {
      if (this.published !== undefined && this.published !== null && article.published !== this.published) {
        return false;
      }

      if (!needle) {
        return true;
      }

      return article.title.toLowerCase().includes(needle) || article.body.toLowerCase().includes(needle);
    });
  }
}
