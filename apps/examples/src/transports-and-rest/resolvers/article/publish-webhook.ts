import { Action, NotFoundError, Property, WithREST, WithResponseHeaders, WithTransports } from 'pierko';

import { WebhookAck } from '../../objects/article.js';
import { articles } from '../../store/articles.js';

/**
 * REST-only webhook endpoint demonstrating `WithREST(...)` combining route, status code,
 * and path/query/header/body bindings in one trait:
 * - `method` + `path`: `POST /:articleId/webhook`
 * - `statusCode`: `202`
 * - `pathParams`: `id` -> `articleId`
 * - `query`: `dryRun`
 * - `headers`: `idempotencyKey` -> `idempotency-key`, `event` -> `x-webhook-event`
 * - `body`: `note`
 * - `WithResponseHeaders`
 */
export class PublishWebhookAction extends Action.Returning(
  () => WebhookAck,
  WithTransports('rest'),
  WithREST({
    method: 'POST',
    path: '/:articleId/webhook',
    statusCode: 202,
    pathParams: { id: 'articleId' },
    query: ['dryRun'],
    headers: { idempotencyKey: 'idempotency-key', event: 'x-webhook-event' },
    body: ['note'],
  }),
  WithResponseHeaders({ 'x-webhook-handled': 'true' }),
) {
  @Property(() => String)
  id!: string;

  @Property(() => Boolean, { defaultValue: false })
  dryRun!: boolean;

  @Property(() => String)
  event!: string;

  @Property(() => String, { nullable: true })
  idempotencyKey?: string | null;

  @Property(() => String, { nullable: true })
  note?: string | null;

  handle() {
    const article = articles.get(this.id);

    if (!article) {
      throw new NotFoundError(`Article "${this.id}" not found`);
    }

    if (!this.dryRun && this.event === 'publish') {
      article.published = true;
    }

    return WebhookAck.create({
      received: true,
      articleId: this.id,
      event: this.event,
      dryRun: this.dryRun,
      idempotencyKey: this.idempotencyKey ?? null,
      note: this.note ?? null,
    });
  }
}
