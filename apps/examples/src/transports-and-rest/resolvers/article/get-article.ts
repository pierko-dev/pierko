import {
  Action,
  Property,
  WithCacheControl,
  WithDescription,
  WithNullable,
  WithPath,
  WithPathParams,
  WithResponseHeaders,
} from 'pierko';

import { Article } from '../../objects/article.js';
import { articles } from '../../store/articles.js';

export class GetArticleBySlugAction extends Action.Returning(
  () => Article,
  WithPath('/by-slug/:articleSlug'),
  WithPathParams({ slug: 'articleSlug' }),
  WithNullable(),
  WithDescription('Finds an article by its URL slug, returning null when not found.'),
  WithCacheControl({ public: true, maxAge: 60, staleWhileRevalidate: 30 }),
  WithResponseHeaders({ 'x-example': 'transports-and-rest' }),
) {
  @Property(() => String)
  slug!: string;

  handle() {
    return [...articles.values()].find((article) => article.slug === this.slug) ?? null;
  }
}
