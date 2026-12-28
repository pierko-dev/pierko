import { Action, Property, WithDescription } from 'pierko';

import { Article } from '../../objects/article.js';
import { articles } from '../../store/articles.js';

export class ListArticlesAction extends Action.Returning(
  () => [Article],
  WithDescription('Lists articles, optionally filtered by published status.'),
) {
  @Property(() => Boolean, { nullable: true })
  published?: boolean | null;

  handle() {
    const all = [...articles.values()];

    if (this.published === undefined || this.published === null) {
      return all;
    }

    return all.filter((article) => article.published === this.published);
  }
}
