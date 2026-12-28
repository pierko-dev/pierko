import { PierkoObject, Property } from 'pierko';

export class Article extends PierkoObject {
  @Property(() => String)
  id!: string;

  @Property(() => String)
  slug!: string;

  @Property(() => String)
  title!: string;

  @Property(() => String)
  body!: string;

  @Property(() => Boolean, { defaultValue: false })
  published!: boolean;
}

export class ArticlePayload extends PierkoObject {
  @Property(() => String)
  slug!: string;

  @Property(() => String)
  title!: string;

  @Property(() => String)
  body!: string;

  @Property(() => Boolean, { defaultValue: false })
  published!: boolean;
}

export class WebhookAck extends PierkoObject {
  @Property(() => Boolean)
  received!: boolean;

  @Property(() => String)
  articleId!: string;

  @Property(() => String)
  event!: string;

  @Property(() => Boolean)
  dryRun!: boolean;

  @Property(() => String, { nullable: true })
  idempotencyKey?: string | null;

  @Property(() => String, { nullable: true })
  note?: string | null;
}
