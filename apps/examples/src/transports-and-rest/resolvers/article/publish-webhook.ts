import {
  Action,
  NotFoundError,
  Property,
  WithBody,
  WithHeaders,
  WithPathParams,
  WithQuery,
  WithResponseHeaders,
  WithRoute,
  WithStatusCode,
  WithTransports,
} from 'pierko';

import { WebhookAck } from '../../objects/article.js';
import { articles } from '../../store/articles.js';

/**
 * REST-only webhook endpoint demonstrating every REST binding trait together:
 * - `WithPathParams` (`articleId` -> `id`)
 * - `WithQuery` (`dryRun`)
 * - `WithHeaders` (`idempotencyKey` -> `idempotency-key`, `event` -> `x-webhook-event`)
 * - `WithBody` (`note`)
 * - `WithStatusCode(202)` + `WithResponseHeaders`
 */
export class PublishWebhookAction extends Action.Returning(
  () => WebhookAck,
  WithTransports('rest'),
  WithRoute('POST', '/:articleId/webhook'),
  WithPathParams({ id: 'articleId' }),
  WithQuery('dryRun'),
  WithHeaders('idempotencyKey'),
  WithHeaders({ event: 'x-webhook-event' }),
  WithBody('note'),
  WithStatusCode(202),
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
