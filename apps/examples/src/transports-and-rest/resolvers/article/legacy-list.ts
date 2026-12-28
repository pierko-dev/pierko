import { Action, WithDeprecated, WithDescription, WithOperation, WithSchemaName, WithTransports } from 'pierko';

import { Article } from '../../objects/article.js';
import { articles } from '../../store/articles.js';

/**
 * Exposed only on GraphQL (`WithTransports('graphql')`), renamed in the schema via
 * `WithSchemaName`, and flagged with `WithDeprecated`.
 */
export class LegacyListAction extends Action.Returning(
  () => [Article],
  WithTransports('graphql'),
  WithOperation('query'),
  WithSchemaName('allArticlesLegacy'),
  WithDeprecated('Use listArticles instead.'),
  WithDescription('Legacy GraphQL-only query kept for backwards compatibility.'),
) {
  handle() {
    return [...articles.values()];
  }
}
