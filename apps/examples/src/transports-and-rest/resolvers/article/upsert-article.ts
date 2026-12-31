import { Action, Property, WithDescription, WithGraphQL, WithREST } from 'pierko';

import { Article, ArticlePayload } from '../../objects/article.js';
import { articles } from '../../store/articles.js';

/**
 * Demonstrates `WithREST` (route, `fullBody` mapping the entire JSON request body into `payload`,
 * and runtime `this.setStatusCode(...)` returning 201 on create and 200 on update) together with
 * `WithGraphQL({ input: { separate: 'pathParams' } })` to lift `:id` outside `UpsertArticleInput`.
 */
export class UpsertArticleAction extends Action(
  () => Article,
  WithREST({ method: 'PUT', path: '/:id', fullBody: 'payload' }),
  WithGraphQL({ input: { separate: 'pathParams' } }),
  WithDescription('Creates or replaces an article, returning 201 on create and 200 on update.'),
) {
  @Property(() => String)
  id!: string;

  @Property(() => ArticlePayload)
  payload!: ArticlePayload;

  handle() {
    const existed = articles.has(this.id);
    const article = Article.create({
      id: this.id,
      slug: this.payload.slug,
      title: this.payload.title,
      body: this.payload.body,
      published: this.payload.published,
    });

    articles.set(this.id, article);
    this.setStatusCode(existed ? 200 : 201);

    return article;
  }
}
