import { Action, WithDeprecated, WithDescription, WithGraphQL, WithTransports } from 'pierko';

import { Article } from '../../objects/article.js';
import { articles } from '../../store/articles.js';

/**
 * GraphQL-only query configured via `WithGraphQL(...)` (`operation: 'query'`, `name: 'allArticlesLegacy'`)
 * and flagged with `WithDeprecated`.
 *
 * `WithTransports('graphql')` is needed here to explicitly disable REST, which is enabled by default
 * (and inherited from `ArticleResolver`'s `WithPath('/articles')`) since `WithGraphQL(...)` is additive.
 */
export class LegacyListAction extends Action.Returning(
  () => [Article],
  WithTransports('graphql'),
  WithGraphQL({ operation: 'query', name: 'allArticlesLegacy' }),
  WithDeprecated('Use listArticles instead.'),
  WithDescription('Legacy GraphQL-only query kept for backwards compatibility.'),
) {
  handle() {
    return [...articles.values()];
  }
}
