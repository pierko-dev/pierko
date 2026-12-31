import { Resolver, WithPath, WithResponseHeaders } from 'pierko';

import { ExperimentalExportAction } from './experimental-export.js';
import { GetArticleBySlugAction } from './get-article.js';
import { LegacyListAction } from './legacy-list.js';
import { ListArticlesAction } from './list-articles.js';
import { PublishWebhookAction } from './publish-webhook.js';
import { RenameArticleAction } from './rename-article.js';
import { SearchArticlesAction } from './search-articles.js';
import { UpsertArticleAction } from './upsert-article.js';

export class ArticleResolver extends Resolver(WithPath('/articles'), WithResponseHeaders({ 'x-powered-by': 'pierko' })) {
  listArticles = ListArticlesAction;
  searchArticles = SearchArticlesAction;
  getArticleBySlug = GetArticleBySlugAction;
  legacyList = LegacyListAction;
  publishWebhook = PublishWebhookAction;
  upsertArticle = UpsertArticleAction;
  renameArticle = RenameArticleAction;
  experimentalExport = ExperimentalExportAction;
}
