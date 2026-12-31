import { Action, NotFoundError, Property, WithDescription, WithGraphQL, WithREST } from 'pierko';

import { Article } from '../../objects/article.js';
import { articles } from '../../store/articles.js';

/**
 * Demonstrates `WithGraphQL({ input: false })` to opt a mutation out of the default
 * GraphQL input-object wrapper and expose flat arguments (`renameArticle(id, title)`),
 * while REST binds `id` from `/:id/rename` and `title` from the JSON body.
 */
export class RenameArticleAction extends Action(
  () => Article,
  WithREST({ method: 'PATCH', path: '/:id/rename' }),
  WithGraphQL({ input: false }),
  WithDescription('Renames an existing article using flat GraphQL arguments.'),
) {
  @Property(() => String)
  id!: string;

  @Property(() => String)
  title!: string;

  handle() {
    const existing = articles.get(this.id);

    if (!existing) {
      throw new NotFoundError(`Article "${this.id}" not found`);
    }

    const updated = Article.create({ ...existing, title: this.title });
    articles.set(this.id, updated);

    return updated;
  }
}
